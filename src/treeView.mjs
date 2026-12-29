import { ancestorChain, findTreeNode, matchTreeNodes } from './taxonomyTree.mjs';
import {
  edgePath,
  fitCamera,
  fitScaleX,
  frameCamera,
  highlightPath,
  labelInView,
  labelShown,
  layoutTree,
  visibleLabels,
  zoomCamera,
} from './treeLayout.mjs';

const STATE_KEY = 'wtm-tree-view';

const RANK_CLASS = {
  kingdom: 'clade',
  subkingdom: 'clade',
  phylum: 'clade',
  subphylum: 'clade',
  class: 'clade',
  subclass: 'clade',
  suborder: 'clade',
  order: 'order',
  family: 'family',
  genus: 'genus',
  species: 'species',
};

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function hashName(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

function readState() {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !parsed.cam ||
      !Number.isFinite(parsed.cam.x) ||
      !Number.isFinite(parsed.cam.y) ||
      !(parsed.cam.k > 0)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeState(state) {
  if (!state) return;
  try {
    sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    /* private mode or a full quota can be ignored */
  }
}

function linkedRank(rank) {
  return rank === 'family' || rank === 'genus' || rank === 'species';
}

/**
 * Fill the taxonomy page. `host` is the .tree-page element. Returns a
 * function that removes the listeners. The shell HTML stays in place.
 */
export function mountTree(host, options) {
  const canvas = host.querySelector('.tree-canvas');
  const crumb = host.querySelector('.tree-crumb');
  const list = host.querySelector('.tree-search-list');
  const field = host.querySelector('.tree-search input');
  const percent = host.querySelector('.tree-pct');
  if (!canvas || !options || !options.tree) return function noop() {};

  const copy = options.copy || {};
  const lang = options.lang || 'en';
  const locale = options.locale || lang;
  const hrefOf = options.hrefOf || (() => '');
  const spokenOf = options.spokenOf || (() => '');
  const namesOf = options.namesOf || (() => []);
  const rankWord = options.rankWord || ((rank) => rank);
  const countOf = options.countOf || ((n) => String(n));
  const onSelect = options.onSelect || (() => {});
  const treeHref = options.treeHref || ((name) => (name ? '#' + encodeURIComponent(name) : ''));

  const layout = layoutTree(options.tree);
  const lines = edgePath(layout.root);
  const view = { w: 0, h: 0 };
  let cam = { x: 28, y: 28, k: 0.05, kx: 0.05 };
  let mode = 'fit';
  let framed = layout.root;
  let hover = null;
  let hoverBox = null;
  let query = '';
  let searchOpen = false;
  let activeHit = 0;
  let hits = [];
  let initialized = false;
  let lastFocus = null;
  let drag = null;
  let pinch = null;
  let hoverTimer = 0;
  let saveTimer = 0;
  let searchTimer = 0;
  let labelKey = '';
  const latest = { current: null };

  function focusName() {
    return hashName(location.hash);
  }

  function snapshot() {
    return {
      cam,
      mode,
      framedId: framed ? framed.id : '',
      focus: focusName(),
    };
  }

  function scheduleSave() {
    latest.current = snapshot();
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => writeState(latest.current), 150);
  }

  function applyCamera(next, nextMode, node) {
    cam = next;
    mode = nextMode;
    framed = node || framed;
    scheduleSave();
    paint();
  }

  function replaceHash(name) {
    const want = name || '';
    lastFocus = want;
    const next = treeHref(want);
    if (location.pathname + location.search + location.hash !== next && next) {
      history.replaceState(null, '', next);
    }
    scheduleSave();
  }

  function frame(node, source) {
    if (!node) return;
    const root = node === layout.root;
    const box = view;
    const next = root ? fitCamera(layout, box.w, box.h) : frameCamera(node, box.w, box.h, layout);
    applyCamera(next, root ? 'fit' : 'free', node);
    replaceHash(root ? '' : node.name);
    if (source) onSelect(node.name, node.rank, source);
    paintChrome();
  }

  function fit() {
    const next = fitCamera(layout, view.w, view.h);
    applyCamera(next, 'fit', layout.root);
    replaceHash('');
    writeState(snapshot());
    paintChrome();
  }

  function readBox() {
    const rect = canvas.getBoundingClientRect();
    const next = { w: Math.round(rect.width), h: Math.round(rect.height) };
    if (next.w === view.w && next.h === view.h) return false;
    view.w = next.w;
    view.h = next.h;
    return true;
  }

  function syncBar() {
    const bar = document.querySelector('.site-bar');
    if (!bar) return;
    const h = Math.ceil(bar.getBoundingClientRect().height);
    if (h > 0) document.documentElement.style.setProperty('--bar-h', h + 'px');
  }

  function settle(fromResize) {
    syncBar();
    readBox();
    if (view.w < 20 || view.h < 20) return;
    if (!initialized) {
      initialized = true;
      const focus = focusName();
      lastFocus = focus;
      const saved = readState();
      if (saved && saved.mode === 'free' && (!focus || saved.focus === focus)) {
        const savedNode = saved.framedId ? layout.nodes.find((node) => node.id === saved.framedId) : null;
        mode = 'free';
        framed = savedNode || layout.root;
        cam = saved.cam;
        if (cam.kx == null) cam = { ...cam, kx: cam.k };
      } else {
        const node = focus ? findTreeNode(layout.root, focus) : null;
        if (node && node !== layout.root) {
          mode = 'free';
          framed = node;
          cam = frameCamera(node, view.w, view.h, layout);
        } else {
          mode = 'fit';
          framed = layout.root;
          cam = fitCamera(layout, view.w, view.h);
        }
      }
      paint();
      paintChrome();
      return;
    }
    const focus = focusName();
    if (!fromResize && focus !== lastFocus) {
      lastFocus = focus;
      const node = focus ? findTreeNode(layout.root, focus) : null;
      if (node && node !== layout.root) applyCamera(frameCamera(node, view.w, view.h, layout), 'free', node);
      else applyCamera(fitCamera(layout, view.w, view.h), 'fit', layout.root);
      paintChrome();
      return;
    }
    if (mode === 'fit') {
      framed = layout.root;
      cam = fitCamera(layout, view.w, view.h);
      paint();
    }
  }

  function shownSpoken(node) {
    const spoken = spokenOf(node);
    if (!spoken) return '';
    if (String(spoken).toLowerCase() === String(node.name).toLowerCase()) return '';
    return spoken;
  }

  function labelHtml(node) {
    const rank = RANK_CLASS[node.rank] || 'clade';
    const hot = hover === node ? ' hot' : '';
    const style = 'left:' + (node.x * (cam.kx ?? cam.k) + cam.x) + 'px;top:' + (node.y * cam.k + cam.y) + 'px';
    const count = node.rank === 'species' ? '' : '<span class="tree-count">' + esc(node.count.toLocaleString(locale)) + '</span>';
    const name = esc(node.name);
    if (linkedRank(node.rank)) {
      return (
        '<a class="tree-label ' + rank + hot + '" style="' + style + '" href="' + esc(hrefOf(node)) + '" data-taxon="' +
        esc(node.name) + '" data-rank="' + esc(node.rank) + '" data-tree="tree_label" data-id="' + esc(node.id) + '">' +
        name + count + '</a>'
      );
    }
    return (
      '<button type="button" class="tree-label ' + rank + hot + '" style="' + style + '" data-id="' + esc(node.id) + '">' +
      name + '<span class="tree-count">' + esc(node.count.toLocaleString(locale)) + '</span></button>'
    );
  }

  function cardHtml() {
    const node = hover && linkedRank(hover.rank) ? hover : null;
    if (!node || !view.w) return '';
    const kx = cam.kx ?? cam.k;
    const width = 220;
    const estHeight = node.rank === 'species' ? 320 : 150;
    const box = hoverBox && hoverBox.id === node.id ? hoverBox : null;
    const anchorLeft = box ? box.left : node.x * kx + cam.x;
    const anchorRight = box ? box.right : anchorLeft + Math.max(48, String(node.name || '').length * 7.8 + 16);
    const anchorY = box ? box.cy : node.y * cam.k + cam.y;
    const rightSide = anchorRight + 10;
    const leftSide = anchorLeft - width - 10;
    const left = rightSide + width <= view.w - 12 ? rightSide : Math.max(8, leftSide);
    const top = Math.max(8, Math.min(anchorY - (node.rank === 'species' ? 80 : 24), Math.max(8, view.h - estHeight)));
    const spoken = shownSpoken(node);
    const plate = node.rank === 'species' && node.species ? node.species.plateGrid || node.species.plate || '' : '';
    const plateHtml = plate
      ? '<a class="tree-card-plate" href="' + esc(hrefOf(node)) + '" data-taxon="' + esc(node.name) + '" data-rank="' +
        esc(node.rank) + '" data-tree="tree_card"><img src="' + esc(plate) + '" alt=""></a>'
      : '';
    const count = node.rank === 'species' ? '' : '<div class="muted">' + esc(countOf(node.count)) + '</div>';
    const latin = node.rank === 'genus' || node.rank === 'species' ? ' latin' : '';
    return (
      '<div class="tree-card' + (node.rank === 'species' ? ' tree-card-species' : '') + '" style="left:' + left + 'px;top:' + top + 'px" data-id="' + esc(node.id) + '">' +
      plateHtml +
      '<div class="kicker">' + esc(rankWord(node.rank)) + '</div>' +
      '<div class="tree-card-name' + latin + '">' + esc(node.name) + '</div>' +
      (spoken ? '<div class="tree-card-common">' + esc(spoken) + '</div>' : '') +
      count +
      '<a class="tree-card-open" href="' + esc(hrefOf(node)) + '" data-taxon="' + esc(node.name) + '" data-rank="' +
      esc(node.rank) + '" data-tree="tree_card">' + esc(openWord(node.rank)) + ' →</a></div>'
    );
  }

  function openWord(rank) {
    if (rank === 'family') return copy.treeOpenFamily || 'Open family';
    if (rank === 'genus') return copy.treeOpenGenus || 'Open genus';
    return copy.treeOpenSpecies || 'Open species';
  }

  function mapHtml() {
    if (!view.w || !layout.width || !layout.height) return '';
    const kx = cam.kx ?? cam.k;
    const rawX = ((-cam.x / kx) / layout.width) * 100;
    const rawY = ((-cam.y / cam.k) / layout.height) * 100;
    const rawW = (view.w / kx / layout.width) * 100;
    const rawH = (view.h / cam.k / layout.height) * 100;
    const x1 = Math.max(0, Math.min(100, rawX));
    const y1 = Math.max(0, Math.min(100, rawY));
    const x2 = Math.max(0, Math.min(100, rawX + rawW));
    const y2 = Math.max(0, Math.min(100, rawY + rawH));
    const w = Math.max(x2 - x1, 4);
    const h = Math.max(y2 - y1, 3);
    const x = Math.min(x1, 100 - w);
    const y = Math.min(y1, 100 - h);
    const hot = hover || (framed && framed !== layout.root ? framed : null);
    const hotPath = hot ? highlightPath(hot) : '';
    return (
      '<button type="button" class="tree-minimap" aria-label="' + esc(copy.treeMinimap || 'Whole tree') + '">' +
      '<span class="tree-minimap-inner"><svg viewBox="0 0 ' + layout.width + ' ' + layout.height + '" preserveAspectRatio="none">' +
      '<path d="' + lines + '"></path>' +
      (hotPath ? '<path class="hot" d="' + hotPath + '"></path>' : '') +
      '</svg><span class="tree-minimap-view" style="left:' + x + '%;top:' + y + '%;width:' + w + '%;height:' + h + '%"></span></span></button>'
    );
  }

  function hotNode() {
    return hover || (framed && framed !== layout.root ? framed : null);
  }

  function paint(hoverOnly) {
    const kx = cam.kx ?? cam.k;
    const labels = visibleLabels(layout.nodes, cam, view.w, view.h).filter(
      (node) => labelShown(node, cam.k) && labelInView(node, cam, view.w, view.h)
    );
    const key = [cam.x, cam.y, cam.k, cam.kx, view.w, view.h, labels.map((node) => node.id).join('|')].join(',');
    if (hoverOnly && key === labelKey && canvas.querySelector('.tree-lines')) {
      updateHover();
      return;
    }
    labelKey = key;
    const hotPath = hotNode() ? highlightPath(hotNode()) : '';
    canvas.innerHTML =
      '<svg class="tree-lines" aria-hidden="true"><title>' + esc(copy.classification || '') + '</title>' +
      '<g transform="translate(' + cam.x + ' ' + cam.y + ') scale(' + kx + ' ' + cam.k + ')">' +
      '<path class="tree-edge" d="' + lines + '"></path>' +
      (hotPath ? '<path class="tree-edge hot" d="' + hotPath + '"></path>' : '') +
      '</g></svg>' +
      labels.map(labelHtml).join('') +
      cardHtml() +
      '<div class="tree-hint">' + esc(copy.treeHint || '') + '</div>' +
      mapHtml();
    if (percent) percent.textContent = Math.round(cam.k * 100) + '%';
  }

  function updateHover() {
    canvas.querySelectorAll('.tree-label.hot').forEach((el) => el.classList.remove('hot'));
    if (hover) {
      const el = canvas.querySelector('.tree-label[data-id="' + (window.CSS && CSS.escape ? CSS.escape(hover.id) : hover.id) + '"]');
      if (el) el.classList.add('hot');
    }
    const edge = canvas.querySelector('.tree-edge.hot');
    const hotPath = hotNode() ? highlightPath(hotNode()) : '';
    if (hotPath) {
      if (edge) edge.setAttribute('d', hotPath);
      else {
        const group = canvas.querySelector('.tree-lines g');
        if (group) group.insertAdjacentHTML('beforeend', '<path class="tree-edge hot" d="' + hotPath + '"></path>');
      }
    } else if (edge) edge.remove();
    const card = canvas.querySelector('.tree-card');
    const node = hover && linkedRank(hover.rank) ? hover : null;
    if (!node) {
      if (card) card.remove();
      return;
    }
    if (card && card.getAttribute('data-id') === node.id) return;
    if (card) card.remove();
    const hint = canvas.querySelector('.tree-hint');
    if (hint) hint.insertAdjacentHTML('beforebegin', cardHtml());
  }

  function paintChrome() {
    if (crumb) {
      const chain = framed ? ancestorChain(framed) : [];
      if (chain.length > 1) {
        crumb.hidden = false;
        crumb.innerHTML = chain.map((node, index) => {
          const sep = index ? '<span class="sep">/</span>' : '';
          if (index === chain.length - 1) return '<span>' + sep + '<b>' + esc(node.name) + '</b></span>';
          return '<span>' + sep + '<button type="button" data-id="' + esc(node.id) + '">' + esc(node.name) + '</button></span>';
        }).join('');
      } else {
        crumb.hidden = true;
        crumb.innerHTML = '';
      }
    }
    if (!list || !field) return;
    const open = searchOpen && query.trim();
    list.hidden = !open;
    field.setAttribute('aria-expanded', open && hits.length > 0 ? 'true' : 'false');
    if (!open) {
      list.innerHTML = '';
      return;
    }
    if (!hits.length) {
      list.innerHTML = '<li class="muted tree-search-empty">' + esc(copy.treeNoMatch || '') + '</li>';
      return;
    }
    list.innerHTML = hits.map((hit, index) => {
      const spoken = shownSpoken(hit.node);
      const count = hit.node.rank === 'species' ? '' : ' · ' + hit.node.count.toLocaleString(locale);
      const latin = hit.node.rank === 'genus' || hit.node.rank === 'species' ? ' class="latin"' : '';
      return (
        '<li role="option" aria-selected="' + (index === activeHit ? 'true' : 'false') + '">' +
        '<button type="button" class="' + (index === activeHit ? 'on' : '') + '" data-id="' + esc(hit.node.id) + '">' +
        '<span' + latin + '>' + esc(hit.node.name) + '</span>' +
        '<span class="muted">' + esc((spoken ? spoken + ' · ' : '') + rankWord(hit.node.rank)) + count + '</span>' +
        '</button></li>'
      );
    }).join('');
  }

  function refreshHits() {
    hits = query.trim() ? matchTreeNodes(layout.nodes, query, namesOf) : [];
    if (activeHit >= hits.length) activeHit = 0;
  }

  function chooseHit(node) {
    const trimmed = query.trim();
    if (trimmed.length >= 2 && options.onSearch) options.onSearch(trimmed, hits.length);
    searchOpen = false;
    hover = null;
    if (field) field.blur();
    frame(node, 'tree_search');
  }

  function nodeFrom(event) {
    const el = event.target.closest('[data-id]');
    if (!el) return null;
    const id = el.getAttribute('data-id');
    return layout.nodes.find((node) => node.id === id) || null;
  }

  function onPointerDown(event) {
    if (event.button != null && event.button !== 0) return;
    if (event.target.closest('a, button, input, .tree-card, .tree-minimap')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, cam, moved: false };
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event) {
    if (!drag || drag.id !== event.pointerId || pinch) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    mode = 'free';
    hover = null;
    hoverBox = null;
    cam = { ...drag.cam, x: drag.cam.x + dx, y: drag.cam.y + dy };
    scheduleSave();
    paint();
  }

  function onPointerUp(event) {
    if (drag && drag.id === event.pointerId) drag = null;
  }

  function onWheel(event) {
    event.preventDefault();
    mode = 'free';
    const rect = canvas.getBoundingClientRect();
    const factor = Math.exp(-event.deltaY * 0.0014);
    cam = zoomCamera(cam, event.clientX - rect.left, event.clientY - rect.top, cam.k * factor, fitScaleX(layout, rect.width));
    scheduleSave();
    paint();
  }

  function onTouchStart(event) {
    if (event.touches.length !== 2) return;
    const [a, b] = event.touches;
    pinch = { dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, cam };
  }

  function onTouchMove(event) {
    if (!pinch || event.touches.length !== 2) return;
    event.preventDefault();
    const [a, b] = event.touches;
    const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
    const rect = canvas.getBoundingClientRect();
    mode = 'free';
    cam = zoomCamera(
      pinch.cam,
      (a.clientX + b.clientX) / 2 - rect.left,
      (a.clientY + b.clientY) / 2 - rect.top,
      pinch.cam.k * (dist / pinch.dist),
      fitScaleX(layout, rect.width)
    );
    scheduleSave();
    paint();
  }

  function onCanvasClick(event) {
    const minimap = event.target.closest('.tree-minimap');
    if (minimap) {
      const rect = minimap.getBoundingClientRect();
      const u = (event.clientX - rect.left) / rect.width;
      const v = (event.clientY - rect.top) / rect.height;
      mode = 'free';
      cam = {
        ...cam,
        x: view.w / 2 - u * layout.width * (cam.kx ?? cam.k),
        y: view.h / 2 - v * layout.height * cam.k,
      };
      scheduleSave();
      paint();
      return;
    }
    if (event.target.closest('a')) return;
    const node = nodeFrom(event);
    if (!node || linkedRank(node.rank)) return;
    frame(node, 'tree_node');
  }

  function onEnter(event) {
    if (event.target.closest('.tree-card')) {
      onCardEnter();
      return;
    }
    const node = nodeFrom(event);
    if (!node) return;
    window.clearTimeout(hoverTimer);
    hoverTimer = 0;
    const target = event.target.closest('.tree-label');
    if (target) {
      const cr = canvas.getBoundingClientRect();
      const tr = target.getBoundingClientRect();
      hoverBox = {
        id: node.id,
        left: tr.left - cr.left,
        right: tr.right - cr.left,
        cy: (tr.top + tr.bottom) / 2 - cr.top,
      };
    }
    if (hover === node) return;
    hover = node;
    paint(true);
  }

  function onLeave(event) {
    const node = nodeFrom(event);
    if (!node) return;
    window.clearTimeout(hoverTimer);
    hoverTimer = window.setTimeout(() => {
      hoverTimer = 0;
      if (hover === node) {
        hover = null;
        paint(true);
      }
    }, 160);
  }

  function onCardEnter() {
    window.clearTimeout(hoverTimer);
    hoverTimer = 0;
  }

  function zoomBy(factor) {
    mode = 'free';
    const curKx = cam.kx ?? cam.k;
    let cx = view.w / 2;
    const left = Math.max(0, cam.x);
    const right = Math.min(view.w, cam.x + layout.width * curKx);
    if (right > left) cx = Math.min(right, Math.max(left, cx));
    cam = zoomCamera(cam, cx, view.h / 2, cam.k * factor, fitScaleX(layout, view.w));
    scheduleSave();
    paint();
  }

  function nudge(dx, dy) {
    mode = 'free';
    cam = { ...cam, x: cam.x + dx, y: cam.y + dy };
    scheduleSave();
    paint();
  }

  function onKey(event) {
    const inField = event.target.closest && event.target.closest('input, textarea, select');
    if (inField) {
      if (event.target !== field) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        activeHit = Math.min(activeHit + 1, Math.max(hits.length - 1, 0));
        paintChrome();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        activeHit = Math.max(activeHit - 1, 0);
        paintChrome();
      } else if (event.key === 'Enter' && hits[activeHit]) {
        event.preventDefault();
        chooseHit(hits[activeHit].node);
      } else if (event.key === 'Escape') {
        searchOpen = false;
        paintChrome();
      }
      return;
    }
    if (event.key === '+' || event.key === '=') zoomBy(1.2);
    else if (event.key === '-' || event.key === '_') zoomBy(1 / 1.2);
    else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      nudge(40, 0);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      nudge(-40, 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      nudge(0, 40);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      nudge(0, -40);
    } else if (event.key === '0') fit();
  }

  function onInput() {
    query = field.value;
    searchOpen = true;
    activeHit = 0;
    refreshHits();
    paintChrome();
    window.clearTimeout(searchTimer);
    const term = query;
    searchTimer = window.setTimeout(() => {
      if (term.trim().length >= 2 && options.onSearch) options.onSearch(term.trim(), hits.length);
    }, 1000);
  }

  function onFocus() {
    searchOpen = true;
    refreshHits();
    paintChrome();
  }

  function onBlur() {
    searchOpen = false;
    paintChrome();
  }

  function onListMouseDown(event) {
    const button = event.target.closest('button[data-id]');
    if (!button) return;
    event.preventDefault();
    const node = layout.nodes.find((item) => item.id === button.getAttribute('data-id'));
    if (node) chooseHit(node);
  }

  function onCrumbClick(event) {
    const button = event.target.closest('button[data-id]');
    if (!button) return;
    const node = layout.nodes.find((item) => item.id === button.getAttribute('data-id'));
    if (node) frame(node, 'tree_crumb');
  }

  function onHash() {
    settle(false);
  }

  function onResize() {
    settle(true);
  }

  const zoomOut = host.querySelector('.tree-zoom-out');
  const zoomIn = host.querySelector('.tree-zoom-in');
  const fitButton = host.querySelector('.tree-fit');

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('touchstart', onTouchStart, { passive: true });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  function onTouchEnd() {
    pinch = null;
  }

  canvas.addEventListener('touchend', onTouchEnd);
  canvas.addEventListener('click', onCanvasClick);
  canvas.addEventListener('mouseover', onEnter);
  canvas.addEventListener('mouseout', onLeave);
  if (zoomOut) zoomOut.addEventListener('click', () => zoomBy(1 / 1.2));
  if (zoomIn) zoomIn.addEventListener('click', () => zoomBy(1.2));
  if (fitButton) fitButton.addEventListener('click', fit);
  if (field) {
    field.addEventListener('input', onInput);
    field.addEventListener('focus', onFocus);
    field.addEventListener('blur', onBlur);
  }
  if (list) list.addEventListener('mousedown', onListMouseDown);
  if (crumb) crumb.addEventListener('click', onCrumbClick);
  window.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', onHash);
  window.addEventListener('resize', onResize);
  document.documentElement.classList.add('tree-open');

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => settle(true)) : null;
  if (observer) observer.observe(canvas);
  settle(false);

  return function unmount() {
    window.clearTimeout(hoverTimer);
    window.clearTimeout(saveTimer);
    window.clearTimeout(searchTimer);
    if (latest.current) writeState(latest.current);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('touchstart', onTouchStart);
    canvas.removeEventListener('touchmove', onTouchMove);
    canvas.removeEventListener('touchend', onTouchEnd);
    canvas.removeEventListener('click', onCanvasClick);
    canvas.removeEventListener('mouseover', onEnter);
    canvas.removeEventListener('mouseout', onLeave);
    if (field) {
      field.removeEventListener('input', onInput);
      field.removeEventListener('focus', onFocus);
      field.removeEventListener('blur', onBlur);
    }
    if (list) list.removeEventListener('mousedown', onListMouseDown);
    if (crumb) crumb.removeEventListener('click', onCrumbClick);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', onHash);
    window.removeEventListener('resize', onResize);
    if (observer) observer.disconnect();
    document.documentElement.classList.remove('tree-open');
  };
}
