export const TREE_ROW = 22;
export const TREE_COL = 210;
const BUS = 28;
const LABEL_GAP = 16;

export function layoutTree(root) {
  if (!root) return null;
  const nodes = [];
  let leaf = 0;
  function walk(node, depth) {
    node.depth = depth;
    node.x = depth * TREE_COL;
    if (!node.children.length) {
      node.y = leaf * TREE_ROW;
      leaf += 1;
    } else {
      node.children.forEach((child) => walk(child, depth + 1));
      const first = node.children[0];
      const last = node.children[node.children.length - 1];
      node.y = (first.y + last.y) / 2;
    }
    node.span = node.children.length ? node.children[node.children.length - 1].y - node.children[0].y : TREE_ROW;
    nodes.push(node);
  }
  walk(root, 0);
  function gaps(node) {
    node.children.forEach((child, index) => {
      const prev = index > 0 ? child.y - node.children[index - 1].y : Infinity;
      const next = index < node.children.length - 1 ? node.children[index + 1].y - child.y : Infinity;
      child.gap = Math.min(prev, next);
      if (!Number.isFinite(child.gap)) child.gap = Math.max(child.span || 0, TREE_ROW * 4);
      gaps(child);
    });
  }
  root.gap = Infinity;
  gaps(root);
  let maxDepth = 0;
  nodes.forEach((node) => {
    if (node.depth > maxDepth) maxDepth = node.depth;
  });
  return {
    root,
    nodes,
    row: TREE_ROW,
    col: TREE_COL,
    width: (maxDepth + 1) * TREE_COL + 40,
    height: Math.max(leaf, 1) * TREE_ROW,
  };
}

export function edgePath(root) {
  let d = '';
  function walk(node) {
    if (!node.children.length) return;
    const busX = node.children[0].x - BUS;
    const y1 = node.children[0].y;
    const y2 = node.children[node.children.length - 1].y;
    d += 'M ' + node.x + ' ' + node.y + ' H ' + busX + ' M ' + busX + ' ' + y1 + ' V ' + y2;
    node.children.forEach((child) => {
      d += ' M ' + busX + ' ' + child.y + ' H ' + (child.x - 4);
    });
    node.children.forEach(walk);
  }
  if (root) walk(root);
  return d;
}

export function highlightPath(node) {
  let d = '';
  let child = node;
  while (child && child.parent) {
    const parent = child.parent;
    const busX = parent.children[0].x - BUS;
    d += 'M ' + parent.x + ' ' + parent.y + ' H ' + busX + ' V ' + child.y + ' H ' + (child.x - 4);
    child = parent;
  }
  return d;
}

export function labelShown(node, scale) {
  if (!node) return false;
  const gap = node.gap;
  if (gap == null || !Number.isFinite(gap)) return true;
  return gap * scale >= LABEL_GAP;
}

export function labelInView(node, cam, viewW, viewH) {
  const kx = cam.kx ?? cam.k;
  const x = node.x * kx + cam.x;
  const y = node.y * cam.k + cam.y;
  return y >= -40 && y <= viewH + 40 && x >= -280 && x <= viewW + 24;
}

/** Screen box of a label. Width is an overestimate so near-misses still count as collisions. */
export function labelBox(node, cam) {
  const kx = cam.kx ?? cam.k;
  const x = node.x * kx + cam.x;
  const y = node.y * cam.k + cam.y;
  const showCount = node.count != null && node.rank !== 'species';
  const countChars = showCount ? String(node.count).length + 1 : 0;
  const width = Math.max(28, String(node.name || '').length * 7.4 + countChars * 6.2 + 16);
  const height = 18;
  return { x, y: y - height / 2, w: width, h: height };
}

function boxesOverlap(a, b) {
  const pad = 2;
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

/**
 * Labels are drawn in screen space, so at a far zoom a parent and its child
 * sit on top of each other even when each is far from its own siblings.
 * Keep the more separated name and drop the one that would cover it.
 */
export function visibleLabels(nodes, cam, viewW, viewH) {
  if (!cam || !viewW || !viewH) return [];
  const candidates = (nodes || []).filter((node) => labelShown(node, cam.k) && labelInView(node, cam, viewW, viewH));
  candidates.sort((a, b) => {
    const ga = Number.isFinite(a.gap) ? a.gap : 1e12;
    const gb = Number.isFinite(b.gap) ? b.gap : 1e12;
    if (gb !== ga) return gb - ga;
    if ((a.depth || 0) !== (b.depth || 0)) return (a.depth || 0) - (b.depth || 0);
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
  const placed = [];
  const boxes = [];
  candidates.forEach((node) => {
    const box = labelBox(node, cam);
    if (boxes.some((other) => boxesOverlap(box, other))) return;
    boxes.push(box);
    placed.push(node);
  });
  return placed;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function fitScaleX(layout, viewW) {
  if (!layout || !viewW) return 0;
  const padX = viewW < 600 ? 16 : 28;
  const width = Math.max(layout.width, 1);
  return clamp((viewW - padX * 2) / width, 0.14, 1);
}

export function fitCamera(layout, viewW, viewH) {
  const padX = viewW < 600 ? 16 : 28;
  const padY = 24;
  const height = Math.max(layout.height, 1);
  const k = Math.max(Math.min((viewH - padY * 2) / height, 1.2), 0.005);
  const kx = Math.max(k, fitScaleX(layout, viewW));
  return { x: padX, y: padY, k, kx };
}

export function frameCamera(node, viewW, viewH, layout) {
  const span = Math.max(node.span || TREE_ROW, TREE_ROW);
  const pad = 48;
  const narrow = viewW < 600;
  let k = (viewH - pad * 2) / span;
  if (node.rank === 'species') k = narrow ? 1.0 : 1.15;
  else if (node.rank === 'genus') k = clamp(k, narrow ? 0.75 : 0.9, 1.35);
  else if (node.rank === 'family') k = clamp(k, narrow ? 0.45 : 0.55, 1.25);
  else k = clamp(k, 0.12, 1);
  k = clamp(k, 0.04, 1.8);

  const minKx = layout ? fitScaleX(layout, viewW) : 0;
  let kx = Math.max(k, minKx);
  if (narrow && (node.rank === 'species' || node.rank === 'genus' || node.rank === 'family')) {
    kx = Math.min(kx, 0.74);
  }

  let anchorX;
  if (node.rank === 'species') {
    anchorX = narrow ? viewW * 0.48 : Math.min(viewW * 0.58, 680);
  } else if (node.rank === 'genus') {
    anchorX = narrow ? viewW * 0.34 : Math.min(viewW * 0.42, 460);
  } else if (node.rank === 'family') {
    anchorX = narrow ? viewW * 0.24 : Math.min(viewW * 0.32, 360);
  } else if (node.rank === 'order') {
    anchorX = narrow ? viewW * 0.20 : Math.min(viewW * 0.26, 300);
  } else {
    anchorX = narrow ? viewW * 0.14 : Math.min(viewW * 0.20, 220);
  }

  return {
    x: anchorX - node.x * kx,
    y: viewH / 2 - node.y * k,
    k,
    kx,
  };
}

/** Keep the world point under (cx, cy) fixed while the scale changes. */
export function zoomCamera(cam, cx, cy, nextK, minKx = 0) {
  const prevKx = cam.kx ?? cam.k;
  const k = clamp(nextK, 0.005, 2);
  const kx = minKx > 0 ? Math.max(k, minKx) : k;
  const wx = (cx - cam.x) / prevKx;
  const wy = (cy - cam.y) / cam.k;
  return { k, kx, x: cx - wx * kx, y: cy - wy * k };
}
