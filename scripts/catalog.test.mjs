import assert from 'node:assert/strict';
import test from 'node:test';
import { COPY, LANGS, CATALOG as siteCatalog, countLabel, parse, recordsLabel, resultsHtml, setCatalog, viewModel } from '../catalog.js';
import { TAXA } from '../taxa.js';
import { EN_GB, prefersBritishEnglish } from '../copy.js';
import { CATALOG } from '../species.js';

setCatalog(CATALOG);

const WHERE = new Set(['wood', 'ground', 'grass']);
const COLOR = new Set(['white', 'yellow', 'red', 'brown', 'green', 'purple', 'dark']);
const HYMENIUM = new Set(['gills', 'tubes', 'ridges', 'folds', 'teeth', 'pits', 'smooth', 'gleba']);

test('each species carries its own identify facts', () => {
  assert.equal(siteCatalog, CATALOG);
  const names = new Set();
  const ids = new Set();
  for (const species of CATALOG) {
    assert.equal(names.has(species.name), false, species.name);
    assert.equal(ids.has(species.id), false, species.name);
    names.add(species.name);
    ids.add(species.id);
    assert.ok(HYMENIUM.has(species.hymenium), species.name);
    assert.ok(species.where.length > 0 && species.where.every((id) => WHERE.has(id)), species.name);
    assert.ok(species.color.length > 0 && species.color.every((id) => COLOR.has(id)), species.name);
    assert.match(species.added, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(species.fruitingFrom >= 1 && species.fruitingFrom <= 12, species.name);
    assert.ok(species.fruitingTo >= 1 && species.fruitingTo <= 12, species.name);
  }
});

test('Not clear skips the underside filter', () => {
  const model = viewModel({ lang: 'en', view: 'identify', search: '?under=gills' });
  assert.match(model.html, /class="petal-tile" aria-pressed="false" data-key="under-skip" data-id=""/);
  assert.match(model.html, />Not clear<\/span><span class="num">/);
  const unclearCount = CATALOG.length.toLocaleString('en-US');
  assert.match(model.html, new RegExp('data-key="under-skip" data-id="">[\\s\\S]*?<span class="num">' + unclearCount + '</span>'));
  assert.match(model.html, /id="identify-where"/);
  assert.equal(model.html.includes('data-id="unclear"'), false);
  assert.match(model.html, /aria-pressed="true"(?: disabled)? data-key="under" data-id="gills"/);
});

test('British English is a spelling overlay, not another language', () => {
  assert.equal(LANGS.length, 35);
  assert.equal(LANGS.some((language) => language.code === 'en_GB'), false);
  assert.equal(COPY.en.colorQuestion, 'What color is the cap?');
  assert.equal(EN_GB.colorQuestion, 'What colour is the cap?');
  assert.equal(prefersBritishEnglish('en-GB'), true);
  assert.equal(prefersBritishEnglish('en_GB'), true);
  assert.equal(prefersBritishEnglish('en-gb-oxendict'), true);
  assert.equal(prefersBritishEnglish('en-UK'), true);
  assert.equal(prefersBritishEnglish('en-US'), false);
  assert.equal(prefersBritishEnglish('en'), false);
  assert.equal(prefersBritishEnglish('en-AU'), false);
  const british = Object.assign({}, COPY.en, EN_GB);
  assert.equal(british.colorQuestion, EN_GB.colorQuestion);
  assert.equal(british.underQuestion, COPY.en.underQuestion);
  for (const key of Object.keys(EN_GB)) {
    assert.equal(typeof COPY.en[key], 'string', key);
    assert.notEqual(EN_GB[key], COPY.en[key], key);
    assert.match(EN_GB[key], /colour/i, key);
    assert.doesNotMatch(COPY.en[key], /colour/i, key);
  }
  for (const [key, value] of Object.entries(COPY.en)) {
    if (typeof value !== 'string' || !/colour/i.test(value)) continue;
    assert.ok(EN_GB[key], key);
  }
  const model = viewModel({ lang: 'en', view: 'identify', search: '' });
  assert.match(model.html, /What color is the cap\?/);
  assert.equal(model.html.includes('What colour is the cap?'), false);
});

test('the season panel is a details element', () => {
  const model = viewModel({ lang: 'en', view: 'identify', search: '' });
  assert.match(model.html, /<details class="season-details" id="identify-season-panel">/);
  assert.equal(model.html.includes('data-season-toggle'), false);
  assert.equal(model.html.includes('seasonOpen'), false);
  assert.match(model.html, /role="radiogroup"/);
  const chosen = viewModel({ lang: 'en', view: 'identify', search: '?season=summer', seasonOpen: true });
  assert.match(chosen.html, /<details class="season-details" id="identify-season-panel" open>/);
  assert.match(chosen.html, /data-key="season" data-id="summer"/);
});

test('every menu language has interface strings', () => {
  assert.equal(LANGS.length, 35);
  for (const { code, name } of LANGS) {
    assert.equal(typeof name, 'string');
    assert.equal(name.length > 0, true, code);
    assert.equal(typeof COPY[code].app, 'string', code);
    assert.equal(typeof COPY[code].one, 'string', code);
    assert.equal(typeof COPY[code].many, 'string', code);
  }
});

test('Simplified Chinese has its own interface strings and species text', () => {
  const simplifiedAt = LANGS.findIndex((language) => language.code === 'zh-hans');
  const traditionalAt = LANGS.findIndex((language) => language.code === 'zh');
  const simplified = LANGS[simplifiedAt];
  const traditional = LANGS[traditionalAt];
  assert.equal(simplifiedAt, traditionalAt - 1);
  assert.equal(simplified.name, '简体中文');
  assert.equal(simplified.locale, 'zh-CN');
  assert.equal(traditional.name, '繁體中文');
  assert.equal(traditional.locale, 'zh-TW');
  assert.match(COPY['zh-hans'].search, /搜索/);
  assert.match(COPY.zh.search, /搜尋/);
  assert.equal(COPY['zh-hans'].app, '那朵蘑菇是什么？');
  assert.equal(COPY.zh.app, '那朵蘑菇是什麼？');
  const bolete = CATALOG.find((species) => species.name === 'Boletus edulis');
  assert.match(bolete.text['zh-hans'].description, /大型外生菌根菌/);
  assert.equal(parse('/zh-hans/mushroom/Boletus_edulis/').lang, 'zh-hans');
  assert.equal(parse('/zh/mushroom/Boletus_edulis/').lang, 'zh');
  const page = viewModel({ lang: 'zh-hans', view: 'mushroom', key: 'Boletus edulis' });
  assert.equal(page.html.includes('A large ectomycorrhizal mushroom'), false);
  assert.match(page.html, /大型外生菌根菌/);
  assert.match(page.title, /那朵蘑菇是什么？/);
  const traditionalPage = viewModel({ lang: 'zh', view: 'mushroom', key: 'Boletus edulis' });
  assert.equal(traditionalPage.html.includes('A large ectomycorrhizal mushroom'), false);
  assert.match(traditionalPage.html, /一種大型外生菌根真菌/);
});

const ABOUT_KEYS = [
  'about',
  'aboutHeadline',
  'aboutLede',
  'aboutFactCollection',
  'aboutFactLanguages',
  'aboutFactKey',
  'aboutFactSteps',
  'plate',
  'aboutWhyKicker',
  'aboutWhyTitle',
  'aboutWhyP1',
  'aboutWhyP2',
  'aboutWhyP3',
  'aboutHowTitle',
  'aboutHowLede',
  'aboutTilePlateT',
  'aboutTilePlateD',
  'field',
  'aboutTilePhotoT',
  'aboutTilePhotoD',
  'aboutTileTextT',
  'aboutTileTextD',
  'aboutLangsTitle',
  'aboutLangsLede',
  'aboutNamesK',
  'aboutNamesNote',
  'sources',
  'aboutSourcesIntro',
  'sourcesName',
  'aboutSrcIfSub',
  'aboutSrcMbSub',
  'aboutSrcGbifSub',
  'sourcesText',
  'aboutSrcGuides',
  'aboutSrcGuidesSub',
  'sourcesImages',
  'aboutSrcPlates',
  'aboutSrcPlatesSub',
  'aboutSrcCommonsSub',
  'keyTitle',
  'keyLede',
  'keyOpen',
  'plantOpen',
  'appInApp',
  'plantInApp',
  'plantLede',
  'sisterSite',
  'aboutSeo',
  'app',
  'nav',
  'language',
  'privacy',
];

const PRIVACY_KEYS = [
  'privacy',
  'privacySeo',
  'privacyLead',
  'privacyAppLink',
  'privacyAnalyticsTitle',
  'privacyAnalytics',
  'privacyChoiceTitle',
  'privacyChoice',
  'privacyStatusOn',
  'privacyStatusOff',
  'gaAllow',
  'gaRefuse',
  'privacyContact',
  'app',
];

function dayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

test('about and privacy follow the language record', () => {
  assert.deepEqual(
    LANGS.filter((item) => item.dir === 'rtl').map((item) => item.code).sort(),
    ['ar', 'fa', 'he']
  );
  assert.deepEqual(
    LANGS.filter((item) => item.lower).map((item) => item.code).sort(),
    ['cs', 'pl', 'ru', 'sk', 'uk']
  );
  const now = new Date();
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const recent = [...siteCatalog]
    .sort((a, b) => {
      if (a.added !== b.added) return a.added < b.added ? 1 : -1;
      return b.id - a.id;
    })
    .slice(0, 7);
  const dated = recent.find((species) => species.added !== today && species.added !== yesterday);

  for (const language of LANGS) {
    const copy = COPY[language.code];
    assert.match(language.locale, /^[a-z]{2,3}-[A-Za-z]{2}$/, language.code);
    assert.equal(typeof language.plural, 'function', language.code);
    for (const key of ABOUT_KEYS) {
      assert.equal(typeof copy[key], 'string', `${language.code}.${key}`);
      assert.ok(copy[key].trim(), `${language.code}.${key}`);
    }
    for (const key of PRIVACY_KEYS) {
      assert.equal(typeof copy[key], 'string', `${language.code}.${key}`);
      assert.ok(copy[key].trim(), `${language.code}.${key}`);
    }
    assert.ok(copy.aboutLangsLede.includes('{n}'), language.code);

    for (const n of [0, 1, 2, 4, 5, 11, 21, 22, 101, 102]) {
      const category = language.plural(n);
      assert.equal(typeof copy[category], 'string', `${language.code} ${n} ${category}`);
      const label = countLabel(n, language.code);
      assert.equal(label, copy[category].replace('{n}', String(n)), `${language.code} ${n}`);
      if (n !== 1) assert.ok(label.includes(String(n)), `${language.code} ${n} ${label}`);
    }

    const about = viewModel({ lang: language.code, view: 'about', search: '' });
    const privacy = viewModel({ lang: language.code, view: 'privacy', search: '' });
    assert.ok(
      about.html.includes(`<div class="k">${esc(copy.aboutFactLanguages)}</div><div class="v">${LANGS.length}</div>`),
      language.code
    );
    assert.ok(about.html.includes(esc(copy.aboutLangsLede.replace('{n}', String(LANGS.length)))), language.code);
    assert.equal(about.html.includes('{n}'), false, language.code);
    assert.equal((about.html.match(/class="lang-chip/g) || []).length, LANGS.length, language.code);
    for (const item of LANGS) {
      const path = item.code === 'en' ? '/about/' : `/${item.code}/about/`;
      assert.ok(about.html.includes(`href="${path}"`), `${language.code} → ${item.code}`);
    }
    assert.ok(privacy.html.includes(esc(copy.privacyLead)), language.code);
    assert.ok(privacy.html.includes(esc(copy.gaAllow)), language.code);
    assert.ok(privacy.html.includes(esc(copy.privacyAnalytics)), language.code);

    const home = viewModel({ lang: language.code, view: 'home', search: '' });
    if (dated) {
      const [year, month, day] = dated.added.split('-').map(Number);
      const formatted = new Intl.DateTimeFormat(language.locale, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(year, month - 1, day));
      assert.ok(home.html.includes(esc(formatted)), `${language.code} ${formatted}`);
    } else {
      const label = recent.some((species) => species.added === today) ? copy.today : copy.yesterday;
      assert.ok(home.html.includes(esc(label)), `${language.code} ${label}`);
    }
  }

  assert.equal(COPY.sl.two, '{n} gobi');
  assert.equal(countLabel(2, 'sl'), COPY.sl.two.replace('{n}', '2'));
  assert.equal(countLabel(102, 'sl'), COPY.sl.two.replace('{n}', '102'));
});

const PLURAL_EXTRAS = new Set(['two', 'few', 'zero']);
const OPTIONAL_KEYS = new Set(['moreNamesOne', 'moreNamesFew']);

test('every language uses one copy shape', () => {
  const enKeys = Object.keys(COPY.en).filter((key) => key !== 'ranks').sort();
  const enRanks = Object.keys(COPY.en.ranks).sort();
  for (const { code } of LANGS) {
    const copy = COPY[code];
    const keys = Object.keys(copy).filter((key) => key !== 'ranks');
    const extra = keys.filter((key) => !enKeys.includes(key) && !PLURAL_EXTRAS.has(key) && !OPTIONAL_KEYS.has(key)).sort();
    const missing = enKeys.filter((key) => !Object.prototype.hasOwnProperty.call(copy, key));
    assert.deepEqual(extra, [], `${code} extra`);
    assert.deepEqual(missing, [], `${code} missing`);
    assert.deepEqual(Object.keys(copy.ranks).sort(), enRanks, code);
    assert.match(copy.capUpTo, /\{n\}/, code);
    for (const key of enKeys) {
      assert.equal(typeof copy[key], 'string', `${code}.${key}`);
      assert.ok(copy[key].trim(), `${code}.${key}`);
    }
    for (const rank of enRanks) {
      assert.equal(typeof copy.ranks[rank], 'string', `${code}.ranks.${rank}`);
      assert.ok(copy.ranks[rank].trim(), `${code}.ranks.${rank}`);
    }
  }
});

function escText(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

test('a species page shows only the Latin name when there is no vernacular', () => {
  const italian = viewModel({ lang: 'it', view: 'mushroom', key: 'Galerina marginata', search: '' });
  assert.match(italian.html, /<h1 class="common latin">Galerina marginata <span class="author">\(Batsch\) Kühner<\/span><\/h1>/);
  assert.doesNotMatch(italian.html, /class="binomen/);
  assert.doesNotMatch(italian.html, /galerina marginata/);
  assert.match(italian.title, /^Galerina marginata — /);
  assert.doesNotMatch(italian.title, /\(/);

  const hindi = viewModel({ lang: 'hi', view: 'mushroom', key: 'Amanita phalloides', search: '' });
  assert.match(hindi.html, /<h1 class="common latin">Amanita phalloides <span class="author">\(Vaill\. ex Fr\.\) Link<\/span><\/h1>/);
  assert.doesNotMatch(hindi.html, /class="binomen/);
  assert.match(hindi.title, /^Amanita phalloides — /);

  const slovakLatin = viewModel({ lang: 'sk', view: 'mushroom', key: 'Hericium americanum', search: '' });
  assert.match(slovakLatin.html, /<h1 class="common latin">Hericium americanum <span class="author">/);
  assert.doesNotMatch(slovakLatin.html, /hericium americanum/);
  assert.doesNotMatch(slovakLatin.html, /class="binomen/);

  const english = viewModel({ lang: 'en', view: 'mushroom', key: 'Amanita phalloides', search: '' });
  assert.match(english.html, /<h1 class="common">death cap<\/h1>/);
  assert.match(english.html, /<div class="binomen latin">Amanita phalloides <span class="author">\(Vaill\. ex Fr\.\) Link<\/span><\/div>/);
  assert.match(english.title, /^death cap \(Amanita phalloides\) — /);

  const slovak = viewModel({ lang: 'sk', view: 'mushroom', key: 'Boletus edulis', search: '' });
  assert.match(slovak.html, /<h1 class="common">hríb smrekový<\/h1>/);
  assert.match(slovak.html, /<div class="binomen latin">Boletus edulis <span class="author">/);
  assert.match(slovak.title, /^hríb smrekový \(Boletus edulis\) — /);
});

test('a species breadcrumb puts the Latin genus beside a shared vernacular', () => {
  const slovak = viewModel({ lang: 'sk', view: 'mushroom', key: 'Boletus edulis', search: '' });
  assert.match(
    slovak.html,
    /<a href="\/sk\/genus\/Boletus\/">hríb <bdi dir="ltr">\(<span class="latin">Boletus<\/span>\)<\/bdi><\/a>/
  );
  const english = viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus edulis', search: '' });
  assert.match(english.html, /<a class="latin" href="\/genus\/Boletus\/">Boletus<\/a>/);
  assert.equal(english.html.includes('(Boletus)'), false);

  const byVernacular = new Map();
  for (const species of CATALOG) {
    const label = TAXA[species.genus] && TAXA[species.genus].sk;
    if (!label) continue;
    if (!byVernacular.has(label)) byVernacular.set(label, new Set());
    byVernacular.get(label).add(species.genus);
  }
  const shared = [...byVernacular.entries()].find(([, genera]) => genera.size > 1);
  assert.ok(shared, 'a Slovak genus vernacular is shared');
  for (const genus of shared[1]) {
    const species = CATALOG.find((item) => item.genus === genus);
    const page = viewModel({ lang: 'sk', view: 'mushroom', key: species.name, search: '' });
    const crumb = page.html.slice(page.html.indexOf('<div class="crumb">'), page.html.indexOf('</div>', page.html.indexOf('<div class="crumb">')) + 6);
    assert.ok(crumb.includes(`(<span class="latin">${genus}</span>)`), species.name);
  }

  const bare = CATALOG.find((species) => !(TAXA[species.genus] && TAXA[species.genus].sk));
  assert.ok(bare, 'a genus has no Slovak vernacular');
  const barePage = viewModel({ lang: 'sk', view: 'mushroom', key: bare.name, search: '' });
  assert.match(
    barePage.html,
    new RegExp(`<a class="latin" href="/sk/genus/${encodeURIComponent(bare.genus)}/">${bare.genus}</a>`)
  );
  assert.equal(barePage.html.includes(`(${bare.genus})`), false);
});

test('a species page shows the plate and photo credits stored on the record', () => {
  for (const species of CATALOG) {
    const page = viewModel({ lang: 'en', view: 'mushroom', key: species.name, search: '' });
    const plate = species.plateCredit;
    assert.ok(page.html.includes(escText(plate.author)), species.name);
    assert.ok(page.html.includes(escText(plate.license)), species.name);
    if (plate.source) assert.ok(page.html.includes(plate.source), `${species.name} plate source`);
    for (const photo of species.photos) {
      assert.ok(page.html.includes(escText(photo.author)), `${species.name} ${photo.author}`);
      assert.ok(page.html.includes(escText(photo.license)), `${species.name} ${photo.license}`);
      assert.ok(page.html.includes(photo.source), `${species.name} photo source`);
      if (photo.licenseUrl) assert.ok(page.html.includes(photo.licenseUrl), species.name);
    }
  }

  const edulis = viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus edulis', search: '' });
  assert.match(
    edulis.html,
    /href="https:\/\/www\.biodiversitylibrary\.org\/item\/22673"[^>]*>L\. Dufour<\/a> · public domain/
  );
  assert.match(edulis.html, /href="https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0"[^>]*>CC BY-SA 4\.0<\/a>/);
  assert.match(edulis.html, /data-caption="Photo 1 of 5"/);
  assert.match(edulis.html, /aria-label="Photo 1 of 5, UuMUfQ, CC BY-SA 4\.0"/);

  const slovak = viewModel({ lang: 'sk', view: 'mushroom', key: 'Boletus edulis', search: '' });
  assert.match(slovak.html, /Fotografia 1 z 5/);
  assert.match(slovak.html, />UuMUfQ</);

  const deathcap = viewModel({ lang: 'sk', view: 'mushroom', key: 'Amanita phalloides', search: '' });
  assert.match(deathcap.html, /Celobiele plodnice sú farebná forma/);
  assert.doesNotMatch(deathcap.html, /All-white fruit bodies/);

  const reticulatus = viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus reticulatus', search: '' });
  assert.match(reticulatus.html, /<span class="credit"><a href="https:\/\/storage\.googleapis\.com\/abshrooms-resources\/photos\/Boletales\/Boletaceae\/Boletus_reticulatus\/Boletus_reticulatus@1600\.webp" target="_blank" rel="noopener noreferrer">Adrian Benko \(Gemini\)<\/a> · Generated by Adrian Benko with Gemini; used with owner&#39;s authorization<\/span>/);

  const panther = viewModel({ lang: 'en', view: 'mushroom', key: 'Amanita pantherina', search: '' });
  assert.match(
    panther.html,
    /href="https:\/\/commons\.wikimedia\.org\/wiki\/File:Amanita_pantherina_2013_G1\.jpg"[^>]*>George Chernilevsky<\/a> · Public domain/
  );

  const about = viewModel({ lang: 'en', view: 'about', search: '' });
  assert.match(about.html, /class="credit">(?:<a[^>]*>)?L\. Dufour/);
  assert.match(about.html, />UuMUfQ</);
});

function lookalikesParagraph(html, heading) {
  const marker = `<div class="k">${heading}</div><p>`;
  const start = html.indexOf(marker);
  assert.ok(start >= 0, heading);
  const from = start + marker.length;
  return html.slice(from, html.indexOf('</p>', from));
}

test('lookalikes link a species that is in the book', () => {
  const reticulatus = viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus reticulatus', search: '' });
  const summer = lookalikesParagraph(reticulatus.html, 'Lookalikes');
  assert.match(summer, /<a class="latin" data-source="lookalike" href="\/mushroom\/Boletus%20edulis\/"><bdi dir="ltr">Boletus edulis<\/bdi><\/a>/);
  assert.match(summer, /href="\/mushroom\/Boletus%20aereus\/"/);
  assert.match(summer, /href="\/mushroom\/Tylopilus%20felleus\/"/);
  assert.match(summer, /href="\/mushroom\/Rubroboletus%20satanas\/"/);

  const edulis = viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus edulis', search: '' });
  const penny = lookalikesParagraph(edulis.html, 'Lookalikes');
  assert.match(penny, /kept separate from Boletus edulis\./);
  assert.equal(penny.includes('/mushroom/Boletus%20edulis/'), false);
  assert.equal(penny.includes('Boletus betulicola</bdi>'), false);
  assert.match(penny, /href="\/mushroom\/Boletus%20reticulatus\/"/);
  assert.match(penny, /href="\/mushroom\/Tylopilus%20felleus\/"/);

  const virosa = viewModel({ lang: 'en', view: 'mushroom', key: 'Amanita virosa', search: '' });
  const destroying = lookalikesParagraph(virosa.html, 'Lookalikes');
  assert.match(
    destroying,
    /<a class="latin" data-source="lookalike" href="\/mushroom\/Amanita%20citrina\/"><bdi dir="ltr">Amanita citrina<\/bdi><\/a> var\. alba/
  );
  assert.match(destroying, /Agaricus species, including Agaricus sylvicola/);
  assert.equal(destroying.includes('Agaricus%20sylvicola'), false);
  assert.match(destroying, /href="\/mushroom\/Agaricus%20campestris\/"/);
  assert.match(destroying, /href="\/mushroom\/Amanita%20verna\/"/);
  assert.match(destroying, /href="\/mushroom\/Amanita%20phalloides\/"/);

  const nuda = viewModel({ lang: 'en', view: 'mushroom', key: 'Lepista nuda', search: '' });
  const blewitt = lookalikesParagraph(nuda.html, 'Lookalikes');
  assert.match(blewitt, /href="\/mushroom\/Collybia%20personata\/"><bdi dir="ltr">Lepista personata<\/bdi>/);
  assert.match(blewitt, /href="\/mushroom\/Collybia%20personata\/"><bdi dir="ltr">Lepista saeva<\/bdi>/);

  const calopus = viewModel({ lang: 'en', view: 'mushroom', key: 'Caloboletus calopus', search: '' });
  const bitter = lookalikesParagraph(calopus.html, 'Lookalikes');
  assert.match(bitter, /Melzer&#39;s/);
  assert.equal(bitter.includes("Melzer's"), false);

  const slovak = viewModel({ lang: 'sk', view: 'mushroom', key: 'Boletus reticulatus', search: '' });
  const skPara = lookalikesParagraph(slovak.html, COPY.sk.lookalikes);
  assert.match(skPara, /href="\/sk\/mushroom\/Boletus%20edulis\/"/);

  // Infraspecific synonyms (var., f., subsp., *) must not claim their parent binomial.
  const luteus = viewModel({ lang: 'en', view: 'mushroom', key: 'Suillus luteus', search: '' });
  const slippery = lookalikesParagraph(luteus.html, 'Lookalikes');
  assert.match(slippery, /Gomphidius glutinosus/);
  assert.equal(slippery.includes('Gomphidius glutinosus</bdi>'), false);

  const polygramma = viewModel({ lang: 'en', view: 'mushroom', key: 'Mycena polygramma', search: '' });
  const grooved = lookalikesParagraph(polygramma.html, 'Lookalikes');
  assert.match(grooved, /Mycena galericulata/);
  assert.equal(grooved.includes('Mycena galericulata</bdi>'), false);

  const cokeri = viewModel({ lang: 'en', view: 'mushroom', key: 'Amanita cokeri', search: '' });
  const coker = lookalikesParagraph(cokeri.html, 'Lookalikes');
  assert.match(coker, /Amanita solitaria/);
  assert.equal(coker.includes('Amanita solitaria</bdi>'), false);

  const lepideus = viewModel({ lang: 'en', view: 'mushroom', key: 'Neolentinus lepideus', search: '' });
  const train = lookalikesParagraph(lepideus.html, 'Lookalikes');
  assert.match(train, /href="\/mushroom\/Cerioporus%20squamosus\/"><bdi dir="ltr">Polyporus squamosus<\/bdi>/);
});

function sectionParagraph(html, heading) {
  const marker = `<div class="k">${heading}</div><p>`;
  const start = html.indexOf(marker);
  assert.ok(start >= 0, heading);
  const from = start + marker.length;
  return html.slice(from, html.indexOf('</p>', from));
}

test('a Latin host links to the plant species or genus', () => {
  const birch = viewModel({ lang: 'en', view: 'mushroom', key: 'Leccinum scabrum', search: '' });
  const habitat = sectionParagraph(birch.html, 'Habitat');
  assert.match(habitat, /<a class="latin" data-sister-place="host" href="https:\/\/whatsthatflower.com\/plant\/Betula%20pendula\/"><bdi dir="ltr">Betula pendula<\/bdi><\/a>/);
  assert.match(habitat, /<a class="latin" data-sister-place="host" href="https:\/\/whatsthatflower.com\/plant\/Betula%20pubescens\/"><bdi dir="ltr">Betula pubescens<\/bdi><\/a>/);

  const slovak = viewModel({ lang: 'sk', view: 'mushroom', key: 'Leccinum scabrum', search: '' });
  const skHabitat = sectionParagraph(slovak.html, COPY.sk.habitat);
  assert.match(skHabitat, /href="https:\/\/whatsthatflower.com\/sk\/plant\/Betula%20pendula\/"/);
  assert.match(skHabitat, /href="https:\/\/whatsthatflower.com\/sk\/plant\/Betula%20pubescens\/"/);

  const arabic = viewModel({ lang: 'ar', view: 'mushroom', key: 'Leccinum scabrum', search: '' });
  const arHabitat = sectionParagraph(arabic.html, COPY.ar.habitat);
  assert.match(arHabitat, /href="https:\/\/whatsthatflower.com\/ar\/plant\/Betula%20pendula\/"><bdi dir="ltr">Betula pendula<\/bdi>/);

  const penny = viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus edulis', search: '' });
  const pennyHabitat = sectionParagraph(penny.html, 'Habitat');
  assert.match(pennyHabitat, /href="https:\/\/whatsthatflower.com\/genus\/Pinus\/"><bdi dir="ltr">Pinus<\/bdi>/);
  assert.equal(penny.html.includes('whatsthatflower.com/plant/'), false);

  const king = viewModel({ lang: 'en', view: 'mushroom', key: 'Pleurotus eryngii', search: '' });
  assert.match(king.html, /<p class="lede">[\s\S]*href="https:\/\/whatsthatflower.com\/plant\/Eryngium%20campestre\/"/);
  assert.match(king.html, /href="https:\/\/whatsthatflower.com\/plant\/Eryngium%20maritimum\/"/);

  const cushion = viewModel({ lang: 'en', view: 'mushroom', key: 'Phellinus pomaceus', search: '' });
  const wood = sectionParagraph(cushion.html, 'Habitat');
  assert.match(wood, /href="https:\/\/whatsthatflower.com\/genus\/Prunus\/"><bdi dir="ltr">Prunus<\/bdi><\/a> trees/);
  assert.equal(wood.includes('Prunus%20trees'), false);

  const slippery = viewModel({ lang: 'en', view: 'mushroom', key: 'Suillus luteus', search: '' });
  const pine = sectionParagraph(slippery.html, 'Habitat');
  assert.match(pine, /href="https:\/\/whatsthatflower.com\/plant\/Pinus%20sylvestris\/"/);
  assert.match(pine, /href="https:\/\/whatsthatflower.com\/plant\/Pinus%20nigra\/"/);
});

test('a species page has Seen in the wild and store badges', () => {
  const page = viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus edulis', search: '' });
  assert.match(page.html, /id="seen" data-latin="Boletus edulis"/);
  assert.match(page.html, /<h2>Seen in the wild<\/h2>/);
  assert.match(page.html, /Public observations only\. Country and month, not a street pin\./);
  assert.match(page.html, /<p class="muted seen-empty" hidden>No public sightings yet\.<\/p>/);
  assert.match(page.html, /<h3 class="seen-count" hidden>0 public records<\/h3>/);
  assert.match(page.html, /Record one in the app/);
  assert.equal(page.html.includes('app-icon-placeholder'), false);
  const seenHtml = page.html.slice(page.html.indexOf('id="seen"'));
  const aside = seenHtml.slice(seenHtml.indexOf('class="aside"'), seenHtml.indexOf('</aside>'));
  assert.match(aside, /data-store="google_play"/);
  assert.match(aside, /data-store="app_store"/);
  assert.equal(recordsLabel(1, 'en'), '1 public record');
  assert.equal(recordsLabel(0, 'en'), '0 public records');
  assert.equal(recordsLabel(2, 'en'), '2 public records');
  assert.equal(recordsLabel(1, 'sk'), '1 verejný záznam');
  assert.equal(recordsLabel(2, 'sk'), '2 verejné záznamy');
  assert.equal(recordsLabel(5, 'sk'), '5 verejných záznamov');
  assert.equal(recordsLabel(2, 'sl'), '2 javna zapisa');
  assert.equal(recordsLabel(0, 'fr'), '0 mention publique');
  const slovak = viewModel({ lang: 'sk', view: 'mushroom', key: 'Boletus edulis', search: '' });
  assert.match(slovak.html, /<h2>Nájdené v prírode<\/h2>/);
  assert.match(slovak.html, /<h3 class="seen-count" hidden>0 verejných záznamov<\/h3>/);
  const order = page.html.indexOf('In the field');
  const seen = page.html.indexOf('Seen in the wild');
  const taxonomy = page.html.indexOf('<h2>Taxonomy</h2>');
  assert.ok(order > 0 && order < seen && seen < taxonomy);
});

test('store badges sit where the flower site puts them', () => {
  const play = 'https://play.google.com/store/apps/details?id=sk.ab.shrooms';
  const apple = 'https://apps.apple.com/us/app/whats-that-mushroom/id6826707489';
  for (const language of LANGS) {
    const copy = COPY[language.code];
    const home = viewModel({ lang: language.code, view: 'home', search: '' });
    const about = viewModel({ lang: language.code, view: 'about', search: '' });
    const identify = viewModel({ lang: language.code, view: 'identify', search: '' });
    const species = viewModel({ lang: language.code, view: 'mushroom', key: 'Boletus edulis', search: '' });
    for (const page of [home, about, identify, species]) {
      assert.ok(page.html.includes(play), language.code);
      assert.ok(page.html.includes(apple), language.code);
      assert.ok(page.html.includes(`alt="${esc(copy.storePlay)}"`), `${language.code} play`);
      assert.ok(page.html.includes(`alt="${esc(copy.storeApple)}"`), `${language.code} apple`);
      assert.equal(page.html.includes('app-banner'), false, `${language.code} static shell`);
    }
    const flowerPlay = 'https://play.google.com/store/apps/details?id=sk.ab.herbs';
    const flowerApple = 'https://apps.apple.com/us/app/whats-that-flower/id1449982118';
    const flowerPrefix = language.code === 'en' ? '' : '/' + language.code;
    const flowerHome = `https://whatsthatflower.com${flowerPrefix}/`;
    const flowerIdentify = `${flowerHome}identify/`;
    for (const page of [home, about]) {
      const band = page.html.slice(page.html.indexOf('class="band identify-band"'));
      assert.ok(band.indexOf(esc(copy.appInApp)) < band.indexOf(esc(copy.plantInApp)), `${language.code} order`);
      assert.ok(band.indexOf(esc(copy.keyOpen)) < band.indexOf(play), `${language.code} mushroom key`);
      assert.ok(band.includes(esc(copy.plantOpen)), `${language.code} plant site`);
      assert.ok(band.indexOf(play) < band.indexOf(flowerPlay), `${language.code} stores`);
      assert.ok(band.includes(flowerApple), `${language.code} apple`);
      assert.ok(band.includes(flowerIdentify), `${language.code} flower web`);
      assert.ok(page.html.includes(`href="${flowerHome}"`), `${language.code} flower home`);
      assert.ok(band.includes('data-sister="1"'), `${language.code} sister stores`);
    }
    assert.equal(identify.html.includes('sk.ab.herbs'), false, `${language.code} identify`);
    assert.equal(species.html.includes('sk.ab.herbs'), false, `${language.code} species`);
    const filters = identify.html.slice(
      identify.html.indexOf('class="identify-filters"'),
      identify.html.indexOf('class="identify-results"')
    );
    assert.ok(filters.includes('class="identify-stores"'), `${language.code} identify`);
    assert.ok(filters.includes(play), `${language.code} identify play`);
    assert.equal(filters.includes('identify-results'), false, language.code);
  }
});

const STIPE_FIELDS = ['stipeHeightFrom', 'stipeHeightTo', 'stipeThickFrom', 'stipeThickTo'];

test('three species store the English stipe size in centimetres', () => {
  function stipeSize(name) {
    const species = CATALOG.find((item) => item.name === name);
    return STIPE_FIELDS.map((field) => species[field]);
  }
  assert.deepEqual(stipeSize('Lactarius lignyotus'), [4, 12, 0.5, 1.5]);
  assert.deepEqual(stipeSize('Entoloma incanum'), [2, 8, 0.1, 0.4]);
  assert.deepEqual(stipeSize('Cantharellus cibarius'), [2, 8, 0.5, 1.5]);
});

function sourceItems(html) {
  const column = html.slice(html.indexOf('class="src-col"'));
  const bib = column.slice(column.indexOf('class="bib"'), column.indexOf('</section>'));
  return [...bib.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((match) => match[1]);
}

test('synonym objects render as a name and an author', () => {
  const blushing = viewModel({ lang: 'en', view: 'mushroom', key: 'Agaricus sylvaticus' });
  assert.equal(blushing.html.includes('[object Object]'), false);
  assert.match(blushing.html, /<span class="latin">Agaricus haemorrhoidarius<\/span> Schulzer/);
  assert.match(blushing.html, /13 more names/);
  const waxcap = viewModel({ lang: 'en', view: 'mushroom', key: 'Hygrophorus chrysodon' });
  assert.match(
    waxcap.html,
    /<span class="latin">Agaricus chrysodon<\/span> var\. <span class="latin">leucodon<\/span> Alb\. &amp; Schwein\./
  );
  const bolete = viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus edulis' });
  assert.match(bolete.html, /<span class="latin">Leccinum edule<\/span> \(Bull\.\) Gray/);
  assert.equal(bolete.html.includes('[object Object]'), false);
});

test('a URL source list renders short titles', () => {
  const bolete = viewModel({ lang: 'sk', view: 'mushroom', key: 'Boletus edulis' });
  const boleteItems = sourceItems(bolete.html);
  assert.ok(boleteItems.some((item) => item.includes('>Index Fungorum</a>')));
  assert.ok(boleteItems.some((item) => item.includes('Ottova encyklopédia húb')));
  const englishBolete = sourceItems(viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus edulis' }).html);
  assert.ok(englishBolete.some((item) => item.includes('>Index Fungorum</a>') && item.includes('356530')));
  assert.ok(englishBolete.some((item) => item.includes('>MycoBank</a>')));
  assert.ok(englishBolete.some((item) => item.includes('>GBIF</a>') && item.includes('5954958')));
  assert.ok(englishBolete.some((item) => item.includes('https://en.wikipedia.org/wiki/Boletus_edulis') && item.includes('>Wikipedia</a>')));
  assert.equal(englishBolete.length, 4);

  const velvet = viewModel({ lang: 'sk', view: 'mushroom', key: 'Flammulina velutipes' });
  const velvetItems = sourceItems(velvet.html);
  assert.ok(velvetItems.some((item) => item.includes('>nahuby.sk</a>')));
  assert.ok(velvetItems.some((item) => item.includes('>Species Fungorum</a>') && item.includes('330940')));
  assert.ok(velvetItems.some((item) => item.includes('>GBIF</a>') && item.includes('3341441')));
  assert.ok(velvetItems.some((item) => item.includes('>botany.cz</a>')));
  for (const item of velvetItems) {
    assert.equal(/<a\b[^>]*><\/a>/.test(item), false, item);
    assert.notEqual(item.replace(/<[^>]+>/g, '').trim(), '');
  }

  const english = viewModel({ lang: 'en', view: 'mushroom', key: 'Flammulina velutipes' });
  const englishItems = sourceItems(english.html);
  assert.ok(englishItems.some((item) => item.includes('>Index Fungorum</a>')));
  assert.ok(englishItems.some((item) => item.includes('>Wikipedia</a>') && !item.includes('class="sub"')));
  assert.ok(englishItems.some((item) => item.includes('>Wikipedia</a>') && item.includes('German')));
  assert.ok(englishItems.some((item) => item.includes('>First Nature</a>')));
  assert.equal(englishItems.filter((item) => item.includes('>Species Fungorum</a>')).length, 1);
  assert.equal(englishItems.filter((item) => item.includes('>GBIF</a>')).length, 1);
  const danish = sourceItems(viewModel({ lang: 'da', view: 'mushroom', key: 'Flammulina velutipes' }).html);
  assert.equal(danish.filter((item) => item.includes('>GBIF</a>')).length, 1);
  assert.equal(englishItems.some((item) => /^<a [^>]*><\/a>$/.test(item) || item.replace(/<[^>]+>/g, '').trim() === ''), false);

  for (const name of ['Amanita muscaria', 'Cantharellus cibarius', 'Macrolepiota procera']) {
    const items = sourceItems(viewModel({ lang: 'en', view: 'mushroom', key: name }).html);
    assert.ok(items.some((item) => item.includes('>Index Fungorum</a>')), name);
    assert.ok(items.some((item) => item.includes('>First Nature</a>')), name);
    assert.ok(items.some((item) => item.includes('>Wikipedia</a>')), name);
    for (const item of items) {
      assert.equal(/<a\b[^>]*><\/a>/.test(item), false, name + ' ' + item);
      assert.notEqual(item.replace(/<[^>]+>/g, '').trim(), '', name);
    }
  }
  const slovakFly = sourceItems(viewModel({ lang: 'sk', view: 'mushroom', key: 'Amanita muscaria' }).html);
  assert.equal(slovakFly.length, 5);
  assert.ok(slovakFly.some((item) => item.includes('>nahuby.sk</a>')));
  const shaggy = sourceItems(viewModel({ lang: 'en', view: 'mushroom', key: 'Chlorophyllum olivieri' }).html);
  assert.equal(shaggy.length, 2);
  assert.ok(shaggy.some((item) => item.includes('>Index Fungorum</a>') && item.includes('374428')));
  assert.ok(shaggy.some((item) => item.includes('>GBIF</a>') && item.includes('5955386')));
});

test('a bad percent-encoding is the missing page, including lists', () => {
  assert.equal(parse('/mushroom/%E0%A4%A/').view, 'missing');
  assert.equal(parse('/family/%/').view, 'missing');
  assert.equal(parse('/genus/%ZZ/').view, 'missing');
  assert.equal(parse('/list/%/').view, 'missing');
  assert.equal(parse('/list/%ZZ/').view, 'missing');
  assert.equal(parse('/sk/list/%E0%A4%A/').view, 'missing');
  assert.equal(parse('/sk/list/%E0%A4%A/').lang, 'sk');
  assert.equal(parse('/list/deadly-poisonous/').view, 'list');
  assert.equal(parse('/list/deadly-poisonous/').key, 'deadly-poisonous');
  assert.equal(parse('/mushroom/Boletus%20edulis/').key, 'Boletus edulis');
  assert.equal(parse('/mushroom/Boletus_edulis/').key, 'Boletus edulis');
  assert.equal(parse('/tree/').view, 'tree');
  assert.equal(parse('/sk/tree/').view, 'tree');
  assert.equal(parse('/sk/tree/').lang, 'sk');
});

test('the taxonomy page lists the book and links a species into the tree', () => {
  const page = viewModel({ lang: 'en', view: 'tree', search: '' });
  assert.equal(page.title, "Taxonomy — What's that mushroom?");
  assert.match(page.html, /class="tree-page"/);
  assert.match(page.html, /class="tree-canvas"/);
  assert.match(page.html, /placeholder="Search families, genera, and species"/);
  assert.match(page.html, /href="\/tree\/"/);
  assert.doesNotMatch(page.html, /class="site-foot"/);
  assert.doesNotMatch(page.html, /\son\w+=/);
  const species = viewModel({ lang: 'en', view: 'mushroom', key: 'Boletus edulis', search: '' });
  assert.match(species.html, /href="\/tree\/#Boletus%20edulis"/);
  assert.match(species.html, />Show in taxonomy</);
  const family = viewModel({ lang: 'sk', view: 'family', key: 'Boletaceae', search: '' });
  assert.match(family.html, /href="\/sk\/tree\/#Boletaceae"/);
  assert.match(family.html, />Zobraziť v taxonómii</);
});

test('every species edibility has a localized label, including unknown', () => {
  for (const species of CATALOG) {
    for (const { code } of LANGS) {
      assert.equal(typeof COPY[code][species.edibility], 'string', `${species.name} ${code}.${species.edibility}`);
      assert.ok(COPY[code][species.edibility].trim(), `${species.name} ${code}.${species.edibility}`);
    }
  }
  for (const name of ['Melanoleuca friesii', 'Amanita flavoconia', 'Leratiomyces percevalii']) {
    const en = viewModel({ lang: 'en', view: 'mushroom', key: name, search: '' });
    assert.match(en.html, /<div class="fact"><div class="k">Edibility<\/div><div class="v">Unknown<\/div><\/div>/, name);
    const sk = viewModel({ lang: 'sk', view: 'mushroom', key: name, search: '' });
    assert.match(sk.html, /<div class="fact"><div class="k">Jedlosť<\/div><div class="v">Neznáma<\/div><\/div>/, name);
  }
});

test('search shows only the Latin name when the stored label repeats it', () => {
  const italian = resultsHtml('Galerina marginata', 'it');
  assert.match(italian, /<b class="latin">Galerina marginata<\/b>/);
  assert.doesNotMatch(italian, /galerina marginata/);
  assert.doesNotMatch(italian, /<b>Galerina marginata<\/b>/);

  const slovak = resultsHtml('Hericium americanum', 'sk');
  assert.match(slovak, /<b class="latin">Hericium americanum<\/b>/);
  assert.doesNotMatch(slovak, /hericium americanum/);

  const english = resultsHtml('Amanita phalloides', 'en');
  assert.match(english, /<b>death cap<\/b> <span class="latin">Amanita phalloides<\/span>/);
});

test('search and taxonomy band handle a family and genus missing from taxa.js', () => {
  const sample = {
    ...CATALOG[0],
    id: 99999,
    name: 'Novagenus novus',
    order: 'Boletales',
    family: 'Novafamiliaceae',
    genus: 'Novagenus',
    summary: ['Boletales', 'Novafamiliaceae', 'Novagenus'],
    path: ['Fungi', 'Dikarya', 'Basidiomycota', 'Agaricomycotina', 'Agaricomycetes', 'Boletales', 'Novafamiliaceae', 'Novagenus'],
    sources: {
      sk: [
        'https://sk.wikipedia.org/wiki/Hr%C3%ADb_smrekov%C3%BD',
        'Hagara, Ladislav, a kol. Ottova encyklopédia húb. Praha: Ottovo nakladatelství, 2015.',
        'javascript:alert(1)',
      ],
    },
  };
  setCatalog(CATALOG.concat([sample]));
  try {
    const familyHits = resultsHtml('Novafam', 'en');
    assert.match(familyHits, /href="\/family\/Novafamiliaceae\/"/);
    const genusHits = resultsHtml('Novagen', 'en');
    assert.match(genusHits, /href="\/genus\/Novagenus\/"/);

    const page = viewModel({ lang: 'sk', view: 'mushroom', key: 'Novagenus novus', search: '' });
    assert.match(page.html, /<div class="rank"><div class="rk">čeľaď<\/div><div><a href="\/sk\/family\/Novafamiliaceae\/">Novafamiliaceae<\/a><\/div><\/div>/);
    assert.match(page.html, /<div class="rank"><div class="rk">rod<\/div><div><a class="latin" href="\/sk\/genus\/Novagenus\/">Novagenus<\/a><\/div><\/div>/);
    assert.match(page.html, /<div class="rank-full"><div class="rk">čeľaď<\/div><div><a href="\/sk\/family\/Novafamiliaceae\/">Novafamiliaceae<\/a><\/div><\/div>/);
    assert.match(page.html, /<div class="rank-full"><div class="rk">rod<\/div><div><a class="latin" href="\/sk\/genus\/Novagenus\/">Novagenus<\/a><\/div><\/div>/);

    const items = sourceItems(page.html);
    assert.ok(items.some((item) => item.includes('Ottova encyklopédia húb') && !item.includes('<a ')));
    assert.equal(items.some((item) => item.includes('javascript:')), false);
  } finally {
    setCatalog(CATALOG);
  }
});
