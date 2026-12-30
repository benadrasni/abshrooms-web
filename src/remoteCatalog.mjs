// Live catalog for the browser. Lists, search, and identify use masked
// collection reads. A species page reads that one species and its text.

const ROOT = 'https://firestore.googleapis.com/v1/projects/abshrooms-a9d4c/databases/(default)/documents';
const STORAGE = 'https://storage.googleapis.com/abshrooms-resources/';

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

const SPECIES_FIELDS = [
  'name',
  'id',
  'author',
  'edibility',
  'hymenium',
  'where',
  'color',
  'fruitingFrom',
  'fruitingTo',
  'capWidthFromCm',
  'capWidthToCm',
  'stipeHeightFromCm',
  'stipeHeightToCm',
  'stipeThicknessFromCm',
  'stipeThicknessToCm',
  'illustrationUrl',
  'added',
  'taxonomy',
];

const TEXT_FIELDS = [
  'description',
  'cap',
  'hymenium',
  'stipe',
  'flesh',
  'sporePrint',
  'habitat',
  'uses',
  'confusion',
  'notes',
];

export function documentUrl(path) {
  const segments = String(path || '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment));
  return ROOT + '/' + segments.join('/');
}

export function listUrl(path, fieldPaths, pageToken) {
  const url = new URL(documentUrl(path));
  url.searchParams.set('pageSize', '300');
  (fieldPaths || []).forEach((field) => url.searchParams.append('mask.fieldPaths', field));
  if (pageToken) url.searchParams.set('pageToken', pageToken);
  return url.toString();
}

export function documentId(resourceName) {
  const segment = String(resourceName || '').split('/').pop() || '';
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function decodeValue(field) {
  if (!field || typeof field !== 'object') return null;
  if (typeof field.stringValue === 'string') return field.stringValue;
  if (field.integerValue != null && field.integerValue !== '') {
    const n = Number(field.integerValue);
    return Number.isFinite(n) ? n : null;
  }
  if (typeof field.doubleValue === 'number') return field.doubleValue;
  if (typeof field.booleanValue === 'boolean') return field.booleanValue;
  if (field.nullValue != null) return null;
  if (typeof field.timestampValue === 'string') return field.timestampValue;
  if (field.arrayValue) {
    const values = field.arrayValue.values || [];
    return values.map((item) => decodeValue(item));
  }
  if (field.mapValue) return decodeFields(field.mapValue.fields);
  return null;
}

export function decodeFields(fields) {
  const out = {};
  if (!fields || typeof fields !== 'object') return out;
  Object.keys(fields).forEach((key) => {
    out[key] = decodeValue(fields[key]);
  });
  return out;
}

export function mediaUrl(path) {
  const value = String(path || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return STORAGE + value.replace(/^\/+/, '');
}

export function mergeUrls(left, right) {
  const out = [];
  const seen = new Set();
  [left, right].forEach((list) => {
    (list || []).forEach((item) => {
      const url = String(item || '').trim();
      if (!url || seen.has(url)) return;
      seen.add(url);
      out.push(url);
    });
  });
  return out;
}

function isPlaceholderTaxon(value) {
  return /^incertae\s+sedis$/i.test(String(value || '').trim());
}

export function speciesFromDoc(id, data) {
  const body = data || {};
  const tax = body.taxonomy && typeof body.taxonomy === 'object' ? body.taxonomy : {};
  const illustration = mediaUrl(body.illustrationUrl);
  const path = RANK_ORDER.map((rank) => tax[rank]).filter((value) => value && !isPlaceholderTaxon(value));
  return {
    id: typeof body.id === 'number' ? body.id : 0,
    name: body.name || id,
    author: body.author || '',
    family: tax.family || '',
    genus: tax.genus || '',
    order: tax.order || '',
    edibility: body.edibility || '',
    hymenium: body.hymenium || '',
    where: Array.isArray(body.where) ? body.where : [],
    color: Array.isArray(body.color) ? body.color : [],
    added: body.added || '',
    fruitingFrom: body.fruitingFrom,
    fruitingTo: body.fruitingTo,
    capFrom: body.capWidthFromCm,
    capTo: body.capWidthToCm,
    stipeHeightFrom: body.stipeHeightFromCm,
    stipeHeightTo: body.stipeHeightToCm,
    stipeThickFrom: body.stipeThicknessFromCm,
    stipeThickTo: body.stipeThicknessToCm,
    plate: illustration,
    plateGrid: illustration ? illustration.replace('@1600.webp', '@400.webp') : '',
    path,
    summary: [tax.order, tax.family, tax.genus].filter(Boolean),
    label: {},
    names: {},
    text: {},
    sources: {},
    synonyms: [],
    photos: [],
    plateCredit: null,
    recordUrls: [],
  };
}

export function applyLanguage(species, lang, data) {
  if (!species || !data) return;
  const label = typeof data.label === 'string' ? data.label.trim() : '';
  if (label) species.label[lang] = label;
  if (!Array.isArray(data.names)) return;
  const names = data.names.map((name) => String(name || '').trim()).filter(Boolean);
  if (names.length) species.names[lang] = names;
}

export function applyText(species, lang, data) {
  if (!species || !data) return;
  applyLanguage(species, lang, data);
  const text = {};
  TEXT_FIELDS.forEach((field) => {
    const value = data[field];
    if (typeof value === 'string' && value.trim()) text[field] = value;
  });
  if (Object.keys(text).length) species.text[lang] = text;
  const urls = Array.isArray(data.sourceUrls) ? data.sourceUrls : [];
  const record = species.recordUrls || [];
  if (urls.length || (lang === 'en' && record.length)) {
    species.sources[lang] = mergeUrls(record, urls);
  }
}

export function synonymsFrom(data) {
  const out = [];
  if (!data) return out;
  const groups = Array.isArray(data.all) && data.all.length
    ? ['all']
    : ['homotypic', 'heterotypic', 'unclassified'];
  groups.forEach((group) => {
    const list = data[group];
    if (!Array.isArray(list)) return;
    list.forEach((item) => {
      if (typeof item === 'string') {
        const line = item.trim();
        if (line) out.push(line);
        return;
      }
      const name = item && String(item.name || '').trim();
      if (!name) return;
      out.push({ name, author: item && item.author ? String(item.author).trim() : '' });
    });
  });
  return out;
}

function plateFigure(figures, currentPlate) {
  const plates = figures.filter(
    (figure) => figure && (figure.role === 'plate' || figure.role === 'illustration')
  );
  if (!plates.length) return null;
  const matched = currentPlate
    ? plates.find((figure) => figure.path && mediaUrl(figure.path) === currentPlate)
    : null;
  if (matched) return matched;
  return plates.find((figure) => figure.role === 'plate') || plates[0];
}

// Older species use role "photo". Later publishes use photo1…photo5,
// and two species use "photograph". A thumbnail is not a field photo.
function isFieldPhoto(figure) {
  if (!figure || !figure.path) return false;
  const role = String(figure.role || '');
  return role === 'photograph' || /^photo\d*$/.test(role);
}

function photoOrder(figure, index) {
  const match = /^photo(\d+)$/.exec(String(figure.role || ''));
  return match ? Number(match[1]) : index;
}

export function applySpeciesBody(species, data) {
  if (!species || !data) return;
  const figures = Array.isArray(data.figures) ? data.figures : [];
  const plate = plateFigure(figures, species.plate);
  if (plate) {
    species.plateCredit = {
      author: plate.author || '',
      license: plate.license || '',
      licenseUrl: plate.licenseUrl || '',
      source: plate.sourceUrl || '',
    };
    if (plate.path) {
      species.plate = mediaUrl(plate.path);
      species.plateGrid = mediaUrl(String(plate.path).replace('@1600.webp', '@400.webp'));
    }
  }
  species.photos = figures
    .map((figure, index) => ({ figure, index }))
    .filter(({ figure }) => isFieldPhoto(figure))
    .sort((a, b) => photoOrder(a.figure, a.index) - photoOrder(b.figure, b.index) || a.index - b.index)
    .map(({ figure }) => ({
      src: mediaUrl(figure.path),
      author: figure.author || '',
      license: figure.license || '',
      licenseUrl: figure.licenseUrl || '',
      source: figure.sourceUrl || '',
    }));
  species.recordUrls = Array.isArray(data.sourceUrls) ? data.sourceUrls.filter(Boolean) : [];
}

async function readJson(res) {
  if (!res.ok) throw new Error('firestore ' + (res.status || ''));
  return res.json();
}

export async function listDocuments(path, fieldPaths, fetchImpl) {
  const fetchFn = fetchImpl || fetch;
  const rows = [];
  let pageToken = '';
  do {
    const res = await fetchFn(listUrl(path, fieldPaths, pageToken));
    const body = await readJson(res);
    (body.documents || []).forEach((doc) => {
      rows.push({ id: documentId(doc.name), data: decodeFields(doc.fields) });
    });
    pageToken = body.nextPageToken || '';
  } while (pageToken);
  return rows;
}

export async function getDocument(path, fetchImpl) {
  const fetchFn = fetchImpl || fetch;
  const res = await fetchFn(documentUrl(path));
  if (res.status === 404) return null;
  const body = await readJson(res);
  return decodeFields(body.fields);
}

let indexPromise = null;
const languagePromises = {};
const detailPromises = {};

export function resetRemoteCatalog() {
  indexPromise = null;
  Object.keys(languagePromises).forEach((key) => {
    delete languagePromises[key];
  });
  Object.keys(detailPromises).forEach((key) => {
    delete detailPromises[key];
  });
}

function attachLanguage(rows, lang, fetchImpl) {
  if (!languagePromises[lang]) {
    languagePromises[lang] = listDocuments(
      'translations/' + lang + '/species',
      ['label', 'names'],
      fetchImpl
    ).then((docs) => {
      const byName = new Map(rows.map((species) => [species.name, species]));
      docs.forEach((doc) => {
        const species = byName.get(doc.id);
        if (species) applyLanguage(species, lang, doc.data);
      });
    }).catch((err) => {
      delete languagePromises[lang];
      throw err;
    });
  }
  return languagePromises[lang];
}

function fetchIndex(fetchImpl) {
  return Promise.all([
    listDocuments('species', SPECIES_FIELDS, fetchImpl),
    listDocuments('synonyms', ['all', 'homotypic', 'heterotypic', 'unclassified'], fetchImpl),
  ]).then(([speciesDocs, synonymDocs]) => {
    const rows = speciesDocs.map((doc) => speciesFromDoc(doc.id, doc.data));
    const byName = new Map(rows.map((species) => [species.name, species]));
    synonymDocs.forEach((doc) => {
      const species = byName.get(doc.id);
      if (species) species.synonyms = synonymsFrom(doc.data);
    });
    return rows;
  });
}

export function loadIndex(lang, fetchImpl) {
  if (!indexPromise) {
    indexPromise = fetchIndex(fetchImpl).catch((err) => {
      indexPromise = null;
      throw err;
    });
  }
  return indexPromise.then((rows) => attachLanguage(rows, lang, fetchImpl).then(() => rows));
}

export function loadDetail(species, lang, fetchImpl) {
  const key = species.name + '\n' + (lang || 'en');
  if (!detailPromises[key]) {
    const code = lang || 'en';
    detailPromises[key] = Promise.all([
      getDocument('species/' + species.name, fetchImpl),
      getDocument('translations/' + code + '/species/' + species.name, fetchImpl),
      code === 'en' ? Promise.resolve(null) : getDocument('translations/en/species/' + species.name, fetchImpl),
    ]).then(([doc, text, english]) => {
      applySpeciesBody(species, doc);
      if (english) applyText(species, 'en', english);
      if (text) applyText(species, code, text);
      return species;
    }).catch((err) => {
      delete detailPromises[key];
      throw err;
    });
  }
  return detailPromises[key];
}
