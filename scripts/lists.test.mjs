import assert from 'node:assert/strict';
import test from 'node:test';
import { CATALOG as speciesCatalog } from '../species.js';
import { CATALOG, LANGS, findSpecies, listSpecies, parse, setCatalog, viewModel, visibleListIds } from '../catalog.js';

setCatalog(speciesCatalog);
import { LISTS } from '../lists.js';

test('the home page shows the lists for that language', () => {
  assert.deepEqual(visibleListIds('en'), ['us-state-mushrooms', 'choice-edible', 'deadly-poisonous']);
  assert.deepEqual(visibleListIds('sk'), ['choice-edible', 'deadly-poisonous']);

  const home = viewModel({ lang: 'en', view: 'home', search: '' });
  const recent = home.html.indexOf('Recently added');
  const lists = home.html.indexOf('Lists of mushrooms');
  const browse = home.html.indexOf('>Browse<');
  assert.ok(recent >= 0 && lists > recent && browse > lists);
  assert.match(home.html, /US state mushrooms/);
  assert.match(home.html, /Choice edibles/);
  assert.match(home.html, /Deadly poisonous/);
  assert.match(home.html, /class="list-line" style="--list-n: 3"/);
  assert.match(home.html, /href="\/list\/us-state-mushrooms\/"/);
  assert.match(home.html, /href="\/list\/choice-edible\/"/);
  assert.match(home.html, /href="\/list\/deadly-poisonous\/"/);
  assert.doesNotMatch(home.html, /Mushroom of the year/);

  const slovak = viewModel({ lang: 'sk', view: 'home', search: '' });
  assert.match(slovak.html, /Zoznamy húb/);
  assert.match(slovak.html, /Výborné/);
  assert.match(slovak.html, /Smrteľne jedovaté/);
  assert.match(slovak.html, /class="list-line" style="--list-n: 2"/);
  assert.match(slovak.html, /href="\/sk\/list\/choice-edible\/"/);
  assert.match(slovak.html, /href="\/sk\/list\/deadly-poisonous\/"/);
  assert.doesNotMatch(slovak.html, /Huby amerických štátov/);
  assert.doesNotMatch(slovak.html, /us-state-mushrooms/);
});

test('a list page shows catalog species and skips the rest', () => {
  const route = parse('/list/deadly-poisonous/');
  assert.equal(route.view, 'list');
  assert.equal(route.key, 'deadly-poisonous');
  const page = viewModel({ ...route, search: '' });
  assert.match(page.title, /^Deadly poisonous — /);
  assert.match(page.html, /class="on" href="\/"/);
  assert.match(page.html, /Amanita phalloides/);
  assert.match(page.html, /Amanita exitialis/);
  assert.match(page.html, /Amanita fuliginea/);
  assert.match(page.html, /Amanita rimosa/);
  assert.match(page.html, /Pleurocybella porrigens/);
  assert.doesNotMatch(page.html, /class="year"/);
  const names = listSpecies('deadly-poisonous').map((row) => row.name);
  assert.deepEqual(names.slice(0, 3), ['Amanita phalloides', 'Amanita virosa', 'Amanita bisporigera']);
  assert.equal(names.at(-1), 'Cortinarius orellanus');
  assert.match(page.html, /Cortinarius rubellus/);
  assert.match(page.html, /Inosperma erubescens/);
  assert.match(page.html, /Galerina marginata/);
  assert.doesNotMatch(page.html, /Tricholoma equestre/);
});

test('the deadly list matches species marked deadly', () => {
  const listed = listSpecies('deadly-poisonous').map((row) => row.name).sort();
  const marked = CATALOG.filter((species) => species.edibility === 'deadly').map((species) => species.name).sort();
  assert.deepEqual(listed, marked);
});

test('the choice list is every language and every choice species', () => {
  const list = LISTS.find((item) => item.id === 'choice-edible');
  assert.ok(list);
  assert.equal(list.type, 'species');
  assert.deepEqual(list.locales, ['*']);
  assert.equal(list.coverSpecies, 'Boletus edulis');
  for (const lang of LANGS) {
    assert.ok(list.titles[lang.code] && list.titles[lang.code].trim(), lang.code);
    assert.ok(list.descriptions[lang.code] && list.descriptions[lang.code].trim(), lang.code);
  }
  assert.deepEqual(Object.keys(list.titles).sort(), LANGS.map((lang) => lang.code).sort());
  const listed = listSpecies('choice-edible').map((row) => row.name);
  const marked = CATALOG.filter((species) => species.edibility === 'choice').map((species) => species.name).sort();
  assert.deepEqual(listed, marked);
  const page = viewModel({ lang: 'ja', view: 'list', key: 'choice-edible', search: '' });
  assert.match(page.title, /^優秀な食用キノコ — /);
  assert.match(page.html, /Boletus edulis/);
  assert.match(page.html, /Sparassis crispa/);
  assert.equal(page.html.indexOf('Agaricus arvensis') < page.html.indexOf('Sparassis crispa'), true);
});

test('region lists sort by place and year lists put the newest year first', () => {
  const states = viewModel({ lang: 'en', view: 'list', key: 'us-state-mushrooms', search: '' });
  assert.match(states.html, /en\.wikipedia\.org/);
  const order = listSpecies('us-state-mushrooms').map((row) => [row.region, row.name]);
  assert.deepEqual(order, [
    ['California', 'Cantharellus californicus'],
    ['Colorado', 'Agaricus julius'],
    ['Illinois', 'Calvatia gigantea'],
    ['Kentucky', 'Lactarius indigo'],
    ['Minnesota', 'Morchella esculenta'],
    ['Oregon', 'Cantharellus formosus'],
    ['Texas', 'Chorioactis geaster'],
    ['Utah', 'Boletus edulis'],
    ['Vermont', 'Hericium americanum'],
  ]);
  let previous = -1;
  for (const [region] of order) {
    const badge = `class="year state">${region}`;
    assert.match(states.html, new RegExp(badge));
    const at = states.html.indexOf(badge);
    assert.ok(at > previous, region);
    previous = at;
  }

  const years = listSpecies('mushroom-of-the-year-de');
  assert.equal(years[0].name, 'Lactarius lignyotus');
  assert.equal(years[0].year, 2027);
  assert.equal(years.at(-1).name, 'Leccinum aurantiacum');
  assert.equal(years.at(-1).year, 1994);
  assert.ok(years.length <= 34);
});

test('2016 on the German and Hungarian year lists is Collybia personata', () => {
  const germany = listSpecies('mushroom-of-the-year-de');
  const hungary = listSpecies('mushroom-of-the-year-hu');
  assert.equal(germany.find((row) => row.year === 2016).name, 'Collybia personata');
  assert.equal(hungary.find((row) => row.year === 2016).name, 'Collybia personata');
});

function cellHtml(html, href) {
  const start = html.indexOf(href);
  assert.ok(start >= 0, href);
  return html.slice(start, html.indexOf('</a>', start));
}

test('a list shows only the Latin name when the species has no vernacular', () => {
  const english = viewModel({ lang: 'en', view: 'list', key: 'deadly-poisonous', search: '' });
  const rimosa = cellHtml(english.html, 'href="/mushroom/Amanita%20rimosa/"');
  assert.match(rimosa, /class="n latin">Amanita rimosa</);
  assert.doesNotMatch(rimosa, /class="l latin"/);
  assert.doesNotMatch(rimosa, /class="g"/);

  const death = cellHtml(english.html, 'href="/mushroom/Amanita%20phalloides/"');
  assert.match(death, /class="n">death cap</);
  assert.match(death, /class="l latin">Amanita phalloides</);
  assert.match(death, /class="g">Amanitaceae</);

  const italian = viewModel({ lang: 'it', view: 'list', key: 'deadly-poisonous', search: '' });
  const bell = cellHtml(italian.html, 'href="/it/mushroom/Galerina%20marginata/"');
  assert.match(bell, /class="n latin">Galerina marginata</);
  assert.doesNotMatch(bell, /galerina marginata/);
  assert.doesNotMatch(bell, /class="l latin"/);
  assert.doesNotMatch(bell, /class="g"/);

  const hindi = viewModel({ lang: 'hi', view: 'list', key: 'deadly-poisonous', search: '' });
  const hindiCap = cellHtml(hindi.html, 'href="/hi/mushroom/Amanita%20phalloides/"');
  assert.match(hindiCap, /class="n latin">Amanita phalloides</);
  assert.doesNotMatch(hindiCap, /class="g"/);

  const family = viewModel({ lang: 'en', view: 'family', key: 'Amanitaceae', search: '' });
  const onFamily = cellHtml(family.html, 'href="/mushroom/Amanita%20rimosa/"');
  assert.match(onFamily, /class="n latin">Amanita rimosa</);
  assert.match(onFamily, /class="g">Amanita</);
});

test('the Estonian year list keeps a genus pick as a genus', () => {
  const rows = listSpecies('mushroom-of-the-year-et');
  assert.equal(rows[0].name, 'Sarcosoma globosum');
  assert.equal(rows[0].genus, '');
  assert.equal(rows[0].year, 2026);
  const root = rows.find((row) => row.year === 2025);
  assert.equal(root.name, 'Heterobasidion');
  assert.equal(root.genus, 'Heterobasidion');
  const penny = rows.find((row) => row.year === 2023);
  assert.equal(penny.name, 'Boletus edulis');
  assert.equal(penny.genus, '');
  const chanterelle = rows.find((row) => row.year === 2017);
  assert.equal(chanterelle.genus, 'Cantharellus');
  assert.equal(chanterelle.name, 'Cantharellus');
  const page = viewModel({ lang: 'et', view: 'list', key: 'mushroom-of-the-year-et', search: '' });
  assert.match(page.html, /href="\/et\/genus\/Cantharellus\/"/);
  assert.match(page.html, /class="n latin">Cantharellus/);
  assert.match(page.html, />Perekond</);
  assert.doesNotMatch(page.html, /Cantharellus%20cibarius/);
  assert.match(page.html, /Heterobasidion/);
  assert.match(page.html, /href="\/et\/genus\/Heterobasidion\/"/);
  assert.ok(page.html.indexOf('>2026<') < page.html.indexOf('>2023<'));
  assert.ok(page.html.indexOf('>2023<') < page.html.indexOf('>2017<'));
});

test('German and Latvian year lists link the catalog species', () => {
  const germanPage = viewModel({ lang: 'de', view: 'list', key: 'mushroom-of-the-year-de', search: '' });
  assert.match(germanPage.html, /href="\/de\/mushroom\/Choiromyces%20meandriformis\/"/);
  assert.match(germanPage.html, /href="\/de\/mushroom\/Clathrus%20ruber\/"/);
  assert.match(germanPage.html, /Roter Gitterling/);
  const latvianPage = viewModel({ lang: 'lv', view: 'list', key: 'mushroom-of-the-year-lv', search: '' });
  assert.match(latvianPage.html, /href="\/lv\/mushroom\/Choiromyces%20meandriformis\/"/);
  assert.match(latvianPage.html, /href="\/lv\/mushroom\/Hericium%20coralloides\/"/);
});

// A year-list row is a catalog species, or one of these gaps. The key is
// (id, year, name). Order does not matter.
const YEAR_LIST_GAPS = [
  ['mushroom-of-the-year-at', 2023, 'Gyromitra inflata'],
  ['mushroom-of-the-year-at', 2026, 'Phaeoclavulina macrospora'],
  ['mushroom-of-the-year-et', 2020, 'Cladonia stellaris'],
  ['mushroom-of-the-year-et', 2021, 'Hydnellum fuligineoviolaceum'],
  ['mushroom-of-the-year-et', 2022, 'Epichloë typhina'],
];

function yearRowKey(id, year, name) {
  return JSON.stringify([id, year, name]);
}

test('every year-list row is a catalog species or an acknowledged gap', () => {
  const expected = new Set(YEAR_LIST_GAPS.map(([id, year, name]) => yearRowKey(id, year, name)));
  const missing = new Set();
  for (const list of LISTS) {
    if (list.type !== 'year') continue;
    for (const entry of list.entries) {
      if (entry.genus) continue;
      if (!findSpecies(entry.name)) missing.add(yearRowKey(list.id, entry.year, entry.name));
    }
  }
  assert.deepEqual(missing, expected);
});

test('a list for another language is not a page', () => {
  const hidden = viewModel({ lang: 'en', view: 'list', key: 'mushroom-of-the-year-de', search: '' });
  assert.match(hidden.html, /That page is not in the catalog/);
  const slovak = parse('/sk/list/us-state-mushrooms/');
  assert.equal(slovak.lang, 'sk');
  assert.equal(slovak.view, 'list');
  const page = viewModel({ ...slovak, search: '' });
  assert.match(page.html, /Táto stránka v katalógu nie je/);
});

test('a species page shows the text for that language', () => {
  const japanese = viewModel({ lang: 'ja', view: 'mushroom', key: 'Boletus edulis', search: '' });
  assert.ok(japanese.description.length > 0);
  assert.match(japanese.description, /^大型の外生菌根菌です/);
  assert.match(japanese.html, /大型の外生菌根菌です/);
  assert.equal(japanese.html.includes('A large ectomycorrhizal mushroom'), false);

  const skAuricularia = viewModel({ lang: 'sk', view: 'mushroom', key: 'Auricularia auricula-judae', search: '' });
  assert.ok(skAuricularia.description.length > 0);
  assert.match(skAuricularia.description, /^Drevokazná rôsolovitá huba/);
  assert.match(skAuricularia.html, /Drevokazná rôsolovitá huba/);
});
