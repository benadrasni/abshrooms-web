// Book-only tree. The root is Fungi. Each species hangs from the rank path
// stored on the catalog row (kingdom through genus). Family, genus, and
// species are the ranks that open index pages.

const RANK_ORDER = [
  'kingdom',
  'subkingdom',
  'phylum',
  'subphylum',
  'class',
  'subclass',
  'order',
  'suborder',
  'family',
  'genus',
];

const FIND_RANK = [
  'species',
  'genus',
  'family',
  'suborder',
  'order',
  'subclass',
  'class',
  'subphylum',
  'phylum',
  'subkingdom',
  'kingdom',
];

function ensureChild(parent, rank, name) {
  const id = rank + ':' + name;
  let child = parent._byId && parent._byId[id];
  if (!child) {
    child = { id, rank, name, count: 0, children: [], parent };
    parent.children.push(child);
    if (!parent._byId) parent._byId = {};
    parent._byId[id] = child;
  }
  return child;
}

function knownRank(taxa, name) {
  const rank = taxa && taxa[name] && taxa[name].rank;
  return rank && RANK_ORDER.indexOf(rank) >= 0 ? rank : '';
}

function speciesRank(species, name) {
  if (!species || !name) return '';
  if (species.genus === name) return 'genus';
  if (species.family === name) return 'family';
  if (species.order === name) return 'order';
  return '';
}

function isPlaceholder(name) {
  return /^incertae\s+sedis$/i.test(name);
}

function chainOf(species, taxa) {
  const path = (Array.isArray(species && species.path) ? species.path : [])
    .map((raw) => String(raw || '').trim())
    .filter((name) => name && !isPlaceholder(name));
  const out = [];
  let cursor = 0;
  path.forEach((name, index) => {
    let rank = knownRank(taxa, name) || speciesRank(species, name);
    if (!rank) {
      let next = RANK_ORDER.length;
      let nextIndex = path.length;
      for (let i = index + 1; i < path.length; i++) {
        const ahead = knownRank(taxa, path[i]) || speciesRank(species, path[i]);
        if (ahead) {
          next = RANK_ORDER.indexOf(ahead);
          nextIndex = i;
          break;
        }
      }
      const remaining = nextIndex - index;
      const slot = Math.min(Math.max(cursor, next - remaining), RANK_ORDER.length - 1);
      rank = RANK_ORDER[slot];
    }
    cursor = RANK_ORDER.indexOf(rank) + 1;
    out.push({ name, rank });
  });
  out.sort((a, b) => RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank));
  return out;
}

function sortTree(node) {
  node.children.forEach(sortTree);
  node.children.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

function stepKey(step) {
  return step.rank + '\0' + step.name;
}

function parseKey(key) {
  const cut = key.indexOf('\0');
  return { rank: key.slice(0, cut), name: key.slice(cut + 1) };
}

function pathChain(species, taxa) {
  return chainOf(species, taxa).filter((step) => !(step.rank === 'kingdom' && step.name === 'Fungi'));
}

// A stored path often skips a rank the rest of the book includes, which would
// draw the same family twice. Each name keeps the parent most species use.
function preferredParents(speciesList, taxa) {
  const votes = new Map();
  (speciesList || []).forEach((species) => {
    const chain = pathChain(species, taxa);
    if (!chain.length) return;
    const full = [{ rank: 'kingdom', name: 'Fungi' }, ...chain];
    for (let i = 1; i < full.length; i++) {
      const child = stepKey(full[i]);
      const parent = stepKey(full[i - 1]);
      let bucket = votes.get(child);
      if (!bucket) {
        bucket = new Map();
        votes.set(child, bucket);
      }
      bucket.set(parent, (bucket.get(parent) || 0) + 1);
    }
  });
  const chosen = new Map();
  votes.forEach((bucket, child) => {
    let best = '';
    let bestCount = -1;
    let bestRank = -1;
    bucket.forEach((count, parent) => {
      const rank = RANK_ORDER.indexOf(parseKey(parent).rank);
      if (count > bestCount || (count === bestCount && rank > bestRank)) {
        best = parent;
        bestCount = count;
        bestRank = rank;
      }
    });
    if (best) chosen.set(child, best);
  });
  return chosen;
}

function canonicalChain(chain, chosen) {
  if (!chain.length) return [];
  const out = [];
  let key = stepKey(chain[chain.length - 1]);
  const seen = new Set();
  while (key && !seen.has(key)) {
    seen.add(key);
    const step = parseKey(key);
    if (step.rank === 'kingdom' && step.name === 'Fungi') break;
    out.push(step);
    key = chosen.get(key) || '';
  }
  out.reverse();
  return out;
}

export function buildTaxonomyTree(speciesList, taxa) {
  const chosen = preferredParents(speciesList, taxa);
  const root = {
    id: 'kingdom:Fungi',
    rank: 'kingdom',
    name: 'Fungi',
    count: 0,
    children: [],
    parent: null,
  };
  (speciesList || []).forEach((species) => {
    const binomial = String((species && species.name) || '').trim();
    const chain = canonicalChain(pathChain(species, taxa), chosen);
    if (!binomial || !chain.length) return;
    let node = root;
    node.count += 1;
    chain.forEach((step) => {
      node = ensureChild(node, step.rank, step.name);
      node.count += 1;
    });
    node = ensureChild(node, 'species', binomial);
    node.count += 1;
    node.species = species;
  });
  sortTree(root);
  return root;
}

function flattenTree(root) {
  const out = [];
  function walk(node) {
    if (!node) return;
    out.push(node);
    node.children.forEach(walk);
  }
  walk(root);
  return out;
}

export function treeCounts(root) {
  let families = 0;
  let genera = 0;
  flattenTree(root).forEach((node) => {
    if (node.rank === 'family') families += 1;
    else if (node.rank === 'genus') genera += 1;
  });
  return { species: root ? root.count : 0, families, genera };
}

export function findTreeNode(root, name) {
  const want = String(name || '').trim();
  if (!root || !want) return null;
  const found = {};
  function walk(node) {
    if (node.name === want && !found[node.rank]) found[node.rank] = node;
    node.children.forEach(walk);
  }
  walk(root);
  for (let i = 0; i < FIND_RANK.length; i++) {
    if (found[FIND_RANK[i]]) return found[FIND_RANK[i]];
  }
  return null;
}

export function ancestorChain(node) {
  const list = [];
  let current = node;
  while (current) {
    list.push(current);
    current = current.parent;
  }
  list.reverse();
  return list;
}

function foldSearch(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function scoreName(folded, needle) {
  if (!folded || !needle) return 99;
  if (folded === needle) return 0;
  if (folded.startsWith(needle)) return 1;
  if (folded.includes(needle)) return 2;
  return 99;
}

/** Families, genera, species, and the ranks above them. `namesOf` returns vernaculars. */
export function matchTreeNodes(nodes, query, namesOf) {
  const needle = foldSearch(query).trim();
  if (!needle) return [];
  const hits = [];
  (nodes || []).forEach((node) => {
    if (!node || node.rank === 'kingdom') return;
    let score = scoreName(foldSearch(node.name), needle);
    const vernaculars = namesOf ? namesOf(node) : [];
    (vernaculars || []).forEach((name) => {
      score = Math.min(score, scoreName(foldSearch(name), needle));
    });
    if (score < 99) hits.push({ node, score });
  });
  hits.sort((a, b) => a.score - b.score || (a.node.name < b.node.name ? -1 : 1));
  return hits.slice(0, 8);
}

export function renderTreeOutline(root, hrefOf, escapeHtml) {
  const esc = escapeHtml || ((value) => String(value || ''));
  function item(node) {
    const href = hrefOf ? hrefOf(node) : '';
    const name = esc(node.name);
    const label = href ? '<a href="' + esc(href) + '">' + name + '</a>' : name;
    const kids = node.children.map(item).join('');
    return '<li>' + label + (kids ? '<ul>' + kids + '</ul>' : '') + '</li>';
  }
  if (!root) return '';
  return '<nav><ul>' + item(root) + '</ul></nav>';
}
