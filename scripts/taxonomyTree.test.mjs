import assert from 'node:assert/strict';
import test from 'node:test';
import { CATALOG } from '../species.js';
import { TAXA as BOOK_TAXA } from '../taxa.js';
import {
  ancestorChain,
  buildTaxonomyTree,
  findTreeNode,
  matchTreeNodes,
  renderTreeOutline,
  treeCounts,
} from '../src/taxonomyTree.mjs';
import { fitCamera, frameCamera, layoutTree, visibleLabels } from '../src/treeLayout.mjs';

const TAXA = {
  Fungi: { rank: 'kingdom' },
  Dikarya: { rank: 'subkingdom' },
  Basidiomycota: { rank: 'phylum' },
  Agaricomycotina: { rank: 'subphylum' },
  Agaricomycetes: { rank: 'class' },
  Agaricomycetidae: { rank: 'subclass' },
  Boletales: { rank: 'order' },
  Agaricales: { rank: 'order' },
  Cantharellales: { rank: 'order' },
  Boletaceae: { rank: 'family' },
  Amanitaceae: { rank: 'family' },
  Hydnaceae: { rank: 'family' },
  Boletus: { rank: 'genus' },
  Amanita: { rank: 'genus' },
  Cantharellus: { rank: 'genus' },
};

function row(name, path) {
  return { name, path, family: path[path.length - 2], genus: path[path.length - 1] };
}

const BOLETE = row('Boletus edulis', [
  'Fungi', 'Dikarya', 'Basidiomycota', 'Agaricomycotina', 'Agaricomycetes',
  'Agaricomycetidae', 'Boletales', 'Boletaceae', 'Boletus',
]);
const AMANITA = row('Amanita muscaria', [
  'Fungi', 'Dikarya', 'Basidiomycota', 'Agaricomycotina', 'Agaricomycetes',
  'Agaricomycetidae', 'Agaricales', 'Amanitaceae', 'Amanita',
]);
const CHANTERELLE = row('Cantharellus cibarius', [
  'Fungi', 'Dikarya', 'Basidiomycota', 'Agaricomycotina', 'Agaricomycetes',
  'Cantharellales', 'Hydnaceae', 'Cantharellus',
]);

function named(root, name, rank) {
  let found = null;
  function walk(node) {
    if (node.name === name && (!rank || node.rank === rank)) found = node;
    node.children.forEach(walk);
  }
  walk(root);
  return found;
}

test('a bolete hangs from Boletus, Boletaceae, and Boletales under Fungi', () => {
  const root = buildTaxonomyTree([BOLETE], TAXA);
  const genus = named(root, 'Boletus', 'genus');
  assert.deepEqual(
    ancestorChain(genus).map((node) => node.name),
    [
      'Fungi',
      'Dikarya',
      'Basidiomycota',
      'Agaricomycotina',
      'Agaricomycetes',
      'Agaricomycetidae',
      'Boletales',
      'Boletaceae',
      'Boletus',
    ]
  );
  assert.equal(named(root, 'Boletus edulis', 'species').species, BOLETE);
  assert.equal(root.count, 1);
  assert.deepEqual(treeCounts(root), { species: 1, families: 1, genera: 1 });
});

test('a path that skips a rank most species include joins that branch', () => {
  const short = row('Suillellus luridus', [
    'Fungi', 'Dikarya', 'Basidiomycota', 'Agaricomycotina', 'Agaricomycetes',
    'Boletales', 'Boletaceae', 'Suillellus',
  ]);
  const second = row('Boletus aereus', BOLETE.path);
  const root = buildTaxonomyTree([BOLETE, second, short], TAXA);
  const family = named(root, 'Boletaceae', 'family');
  assert.equal(family.count, 3);
  assert.equal(family.parent.name, 'Boletales');
  assert.equal(named(root, 'Boletales', 'order').parent.name, 'Agaricomycetidae');
  assert.deepEqual(
    named(root, 'Agaricomycetes', 'class').children.map((node) => node.name),
    ['Agaricomycetidae']
  );
  assert.equal(named(root, 'Suillellus luridus', 'species').parent.name, 'Suillellus');
});

test('a skipped subclass leaves the order directly under the class', () => {
  const root = buildTaxonomyTree([CHANTERELLE, BOLETE], TAXA);
  const klass = named(root, 'Agaricomycetes', 'class');
  assert.deepEqual(
    klass.children.map((node) => node.name),
    ['Agaricomycetidae', 'Cantharellales']
  );
  assert.equal(named(root, 'Cantharellales', 'order').parent, klass);
  assert.equal(root.count, 2);
});

test('families, genera, and species sort by Latin code point', () => {
  const root = buildTaxonomyTree([BOLETE, AMANITA], TAXA);
  const subclass = named(root, 'Agaricomycetidae', 'subclass');
  assert.deepEqual(
    subclass.children.map((node) => node.name),
    ['Agaricales', 'Boletales']
  );
  assert.deepEqual(
    named(root, 'Agaricales', 'order').children.map((node) => node.name),
    ['Amanitaceae']
  );
});

test('a name missing from the rank list still keeps its place in the path', () => {
  const root = buildTaxonomyTree([
    row('Boletus aereus', [
      'Fungi', 'Dikarya', 'Basidiomycota', 'Agaricomycotina', 'Agaricomycetes',
      'Agaricomycetidae', 'Boletales', 'Newaceae', 'Boletus',
    ]),
  ], TAXA);
  assert.equal(named(root, 'Newaceae', 'family').parent.name, 'Boletales');
  assert.equal(named(root, 'Boletus', 'genus').parent.name, 'Newaceae');
});

test('a species with both family and genus missing from taxa keeps family and genus ranks', () => {
  const path = [
    'Fungi', 'Dikarya', 'Basidiomycota', 'Agaricomycotina', 'Agaricomycetes',
    'Boletales', 'Incrustoporiaceae', 'Tyromyces',
  ];
  for (const species of [row('Tyromyces chioneus', path), { name: 'Tyromyces chioneus', path }]) {
    const root = buildTaxonomyTree([species], TAXA);
    assert.equal(named(root, 'Incrustoporiaceae', 'family').parent.name, 'Boletales');
    assert.equal(named(root, 'Tyromyces', 'genus').parent.name, 'Incrustoporiaceae');
    assert.equal(named(root, 'Tyromyces chioneus', 'species').parent.name, 'Tyromyces');
    const html = renderTreeOutline(root, (node) => {
      if (node.rank === 'family') return '/family/' + node.name + '/';
      if (node.rank === 'genus') return '/genus/' + node.name + '/';
      return '';
    }, (value) => String(value));
    assert.match(html, /href="\/family\/Incrustoporiaceae\/"/);
    assert.match(html, /href="\/genus\/Tyromyces\/"/);
  }
});

test('an empty path is left out of the tree', () => {
  const root = buildTaxonomyTree([{ name: 'Orphan spec', path: [] }, BOLETE], TAXA);
  assert.equal(root.count, 1);
  assert.equal(named(root, 'Orphan spec'), null);
});

test('find prefers a species over a genus of the same spelling', () => {
  const root = buildTaxonomyTree([BOLETE], TAXA);
  assert.equal(findTreeNode(root, 'Boletus').rank, 'genus');
  assert.equal(findTreeNode(root, 'Boletus edulis').rank, 'species');
  assert.equal(findTreeNode(root, 'Fungi').rank, 'kingdom');
  assert.equal(findTreeNode(root, ''), null);
});

test('search matches a vernacular and keeps the closer name first', () => {
  const root = buildTaxonomyTree([BOLETE, AMANITA], TAXA);
  const hits = matchTreeNodes(root.children.concat(flatten(root)), 'hríb', (node) => (
    node.name === 'Boletaceae' ? ['hríbovité'] : []
  ));
  assert.equal(hits[0].node.name, 'Boletaceae');
  assert.equal(matchTreeNodes(flatten(root), 'amanita', () => [])[0].node.rank, 'genus');
});

test('the outline links family, genus, and species', () => {
  const root = buildTaxonomyTree([BOLETE], TAXA);
  const html = renderTreeOutline(root, (node) => {
    if (node.rank === 'species') return '/mushroom/Boletus%20edulis/';
    if (node.rank === 'family') return '/family/Boletaceae/';
    return '';
  }, (value) => String(value));
  assert.match(html, /<a href="\/family\/Boletaceae\/">Boletaceae<\/a>/);
  assert.match(html, /<a href="\/mushroom\/Boletus%20edulis\/">Boletus edulis<\/a>/);
  assert.match(html, /<li>Fungi<ul>/);
});

test('the fitted camera keeps the root on screen', () => {
  const layout = layoutTree(buildTaxonomyTree([BOLETE, AMANITA, CHANTERELLE], TAXA));
  const cam = fitCamera(layout, 1200, 800);
  assert.ok(cam.k > 0 && cam.k <= 1.2);
  assert.ok(cam.kx >= cam.k);
  const framed = frameCamera(named(layout.root, 'Boletaceae', 'family'), 1200, 800, layout);
  assert.ok(framed.k > cam.k);
  const labels = visibleLabels(layout.nodes, cam, 1200, 800);
  assert.ok(labels.some((node) => node.name === 'Fungi'));
});

test('Incertae sedis is dropped and never merges orders across classes', () => {
  const taxa = {
    ...TAXA,
    Tremellomycetes: { rank: 'class' },
    Tremellales: { rank: 'order' },
    Tremellaceae: { rank: 'family' },
    Tremella: { rank: 'genus' },
    Polyporales: { rank: 'order' },
    Polyporaceae: { rank: 'family' },
    Trametes: { rank: 'genus' },
    'Incertae sedis': { rank: 'subclass' },
  };
  const polypore = row('Trametes versicolor', [
    'Fungi', 'Dikarya', 'Basidiomycota', 'Agaricomycotina', 'Agaricomycetes',
    'Incertae sedis', 'Polyporales', 'Polyporaceae', 'Trametes',
  ]);
  const jelly = row('Tremella mesenterica', [
    'Fungi', 'Dikarya', 'Basidiomycota', 'Agaricomycotina', 'Tremellomycetes',
    'Incertae sedis', 'Tremellales', 'Tremellaceae', 'Tremella',
  ]);
  const root = buildTaxonomyTree([polypore, jelly], taxa);
  assert.equal(named(root, 'Incertae sedis'), null);
  assert.equal(named(root, 'Polyporales', 'order').parent.name, 'Agaricomycetes');
  assert.equal(named(root, 'Tremellales', 'order').parent.name, 'Tremellomycetes');
  assert.equal(named(root, 'Tremellomycetes', 'class').parent.name, 'Agaricomycotina');
});

test('a scrambled path still hangs the species from its genus and full lineage', () => {
  const scrambled = row('Boletus edulis', [
    'Agaricomycetes', 'Boletaceae', 'Boletus', 'Fungi', 'Boletales',
    'Basidiomycota', 'Agaricomycetidae', 'Dikarya', 'Agaricomycotina',
  ]);
  const root = buildTaxonomyTree([scrambled], TAXA);
  const sp = named(root, 'Boletus edulis', 'species');
  assert.deepEqual(
    ancestorChain(sp).map((node) => node.name),
    [
      'Fungi',
      'Dikarya',
      'Basidiomycota',
      'Agaricomycotina',
      'Agaricomycetes',
      'Agaricomycetidae',
      'Boletales',
      'Boletaceae',
      'Boletus',
      'Boletus edulis',
    ]
  );
});

test('the book catalog tree has no Incertae sedis and places every species under its genus', () => {
  const root = buildTaxonomyTree(CATALOG, BOOK_TAXA);
  const all = flatten(root);
  assert.equal(all.filter((n) => /incertae/i.test(n.name)).length, 0);
  const speciesNodes = all.filter((n) => n.rank === 'species');
  assert.equal(speciesNodes.length, CATALOG.length);
  for (const node of speciesNodes) {
    assert.equal(node.parent.rank, 'genus', `${node.name} hangs from ${node.parent.rank}:${node.parent.name}`);
  }
  const expectedFamilies = new Set(CATALOG.map((s) => s.family).filter(Boolean)).size;
  const expectedGenera = new Set(CATALOG.map((s) => s.genus).filter(Boolean)).size;
  assert.deepEqual(treeCounts(root), {
    species: CATALOG.length,
    families: expectedFamilies,
    genera: expectedGenera,
  });
});

function flatten(root) {
  const out = [];
  function walk(node) {
    out.push(node);
    node.children.forEach(walk);
  }
  walk(root);
  return out;
}
