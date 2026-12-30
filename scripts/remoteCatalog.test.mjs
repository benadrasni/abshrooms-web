import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyLanguage,
  applySpeciesBody,
  applyText,
  decodeFields,
  documentId,
  documentUrl,
  listDocuments,
  listUrl,
  loadDetail,
  loadIndex,
  mediaUrl,
  resetRemoteCatalog,
  speciesFromDoc,
  synonymsFrom,
} from '../src/remoteCatalog.mjs';

test('document urls encode the Latin name', () => {
  assert.equal(
    documentUrl('species/Boletus edulis'),
    'https://firestore.googleapis.com/v1/projects/abshrooms-a9d4c/databases/(default)/documents/species/Boletus%20edulis'
  );
  assert.equal(documentId('projects/x/documents/species/Boletus%20edulis'), 'Boletus edulis');
  const listed = new URL(listUrl('translations/en/species', ['label', 'names'], ''));
  assert.equal(listed.searchParams.get('pageSize'), '300');
  assert.deepEqual(listed.searchParams.getAll('mask.fieldPaths'), ['label', 'names']);
});

test('a species document becomes a catalog card', () => {
  const species = speciesFromDoc('Boletus edulis', decodeFields({
    id: { integerValue: '0' },
    name: { stringValue: 'Boletus edulis' },
    author: { stringValue: 'Bull.' },
    edibility: { stringValue: 'choice' },
    hymenium: { stringValue: 'tubes' },
    where: { arrayValue: { values: [{ stringValue: 'ground' }] } },
    color: { arrayValue: { values: [{ stringValue: 'brown' }] } },
    fruitingFrom: { integerValue: '6' },
    fruitingTo: { integerValue: '11' },
    capWidthFromCm: { integerValue: '5' },
    stipeThicknessFromCm: { doubleValue: 0.5 },
    illustrationUrl: { stringValue: 'photos/Boletales/Boletaceae/Boletus_edulis/Boletus_edulis@1600.webp' },
    added: { stringValue: '2026-10-22' },
    taxonomy: {
      mapValue: {
        fields: {
          kingdom: { stringValue: 'Fungi' },
          subclass: { stringValue: 'Incertae sedis' },
          order: { stringValue: 'Boletales' },
          family: { stringValue: 'Boletaceae' },
          genus: { stringValue: 'Boletus' },
        },
      },
    },
  }));
  assert.equal(species.id, 0);
  assert.equal(species.family, 'Boletaceae');
  assert.deepEqual(species.path, ['Fungi', 'Boletales', 'Boletaceae', 'Boletus']);
  assert.deepEqual(species.where, ['ground']);
  assert.equal(species.capFrom, 5);
  assert.equal(species.stipeThickFrom, 0.5);
  assert.equal(species.summary[0], 'Boletales');
  assert.equal(
    species.plate,
    'https://storage.googleapis.com/abshrooms-resources/photos/Boletales/Boletaceae/Boletus_edulis/Boletus_edulis@1600.webp'
  );
  assert.match(species.plateGrid, /@400\.webp$/);
  applyLanguage(species, 'en', { label: 'penny bun', names: ['cep', 'king bolete'] });
  assert.equal(species.label.en, 'penny bun');
  assert.deepEqual(species.names.en, ['cep', 'king bolete']);
});

test('a species page takes the plate, the photos, and one language', () => {
  const species = speciesFromDoc('Boletus edulis', { name: 'Boletus edulis', illustrationUrl: 'photos/x@1600.webp' });
  applySpeciesBody(species, {
    sourceUrls: ['https://www.indexfungorum.org/Names/NamesRecord.asp?RecordID=356530'],
    figures: [
      {
        role: 'plate',
        path: 'photos/x@1600.webp',
        author: 'L. Dufour',
        license: 'Public domain',
        sourceUrl: 'https://www.biodiversitylibrary.org/item/22673',
      },
      {
        role: 'photo',
        path: 'photos/be1.webp',
        author: 'UuMUfQ',
        license: 'CC BY-SA 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:be1',
      },
    ],
  });
  applyText(species, 'en', {
    description: 'A large mushroom.',
    sourceUrls: ['https://en.wikipedia.org/wiki/Boletus_edulis'],
  });
  applyText(species, 'sk', {
    description: 'Veľká huba.',
    label: 'hríb smrekový',
    sourceUrls: ['https://www.nahuby.sk/atlas'],
  });
  assert.equal(species.plateCredit.author, 'L. Dufour');
  const illustrated = speciesFromDoc('Hygrophorus russula', {
    name: 'Hygrophorus russula',
    illustrationUrl: 'photos/h@1600.webp',
  });
  applySpeciesBody(illustrated, {
    figures: [
      {
        role: 'illustration',
        path: 'photos/h@1600.webp',
        author: 'Adrian Benko (Gemini)',
        license: 'Generated with Gemini',
        sourceUrl: 'https://storage.googleapis.com/abshrooms-resources/photos/h@1600.webp',
      },
    ],
  });
  assert.equal(illustrated.plateCredit.author, 'Adrian Benko (Gemini)');
  assert.equal(species.photos.length, 1);
  assert.equal(species.photos[0].src, mediaUrl('photos/be1.webp'));

  const numbered = speciesFromDoc('Fuscopostia fragilis', {
    name: 'Fuscopostia fragilis',
    illustrationUrl: 'photos/x@1600.webp',
  });
  applySpeciesBody(numbered, {
    figures: [
      { role: 'illustration', path: 'photos/x@1600.webp', author: 'Adrian Benko (Gemini)' },
      { role: 'illustration_thumbnail', path: 'photos/x@400.webp', author: 'Thumb' },
      { role: 'photo2', path: 'photos/p2.webp', author: 'Two', license: 'CC BY-SA 4.0' },
      { role: 'photo10', path: 'photos/p10.webp', author: 'Ten' },
      { role: 'photo1', path: 'photos/p1.webp', author: 'One' },
      { role: 'photo', path: '', author: 'Missing' },
    ],
  });
  assert.deepEqual(numbered.photos.map((photo) => photo.author), ['One', 'Two', 'Ten']);
  assert.equal(numbered.photos[1].license, 'CC BY-SA 4.0');
  assert.equal(numbered.plateCredit.author, 'Adrian Benko (Gemini)');

  const photographed = speciesFromDoc('Climacodon septentrionalis', {
    name: 'Climacodon septentrionalis',
  });
  applySpeciesBody(photographed, {
    figures: [
      { role: 'illustration', path: 'photos/c@1600.webp' },
      { role: 'photograph', path: 'photos/c1.webp', author: 'A' },
      { role: 'photograph', path: 'photos/c2.webp', author: 'B' },
    ],
  });
  assert.deepEqual(
    photographed.photos.map((photo) => photo.src),
    [mediaUrl('photos/c1.webp'), mediaUrl('photos/c2.webp')]
  );
  assert.equal(species.text.en.description, 'A large mushroom.');
  assert.equal(species.text.sk.description, 'Veľká huba.');
  assert.ok(species.sources.en.includes('https://en.wikipedia.org/wiki/Boletus_edulis'));
  assert.ok(species.sources.sk.includes('https://www.nahuby.sk/atlas'));
  assert.deepEqual(synonymsFrom({
    homotypic: [{ name: 'Leccinum edule', author: '(Bull.) Gray' }, 'Agaricus russula Schaeff. ex Fr.'],
    heterotypic: ['  '],
  }), [
    { name: 'Leccinum edule', author: '(Bull.) Gray' },
    'Agaricus russula Schaeff. ex Fr.',
  ]);
  assert.deepEqual(synonymsFrom({
    homotypic: ['Agaricus chrysodon Batsch'],
    heterotypic: [],
    all: ['Agaricus chrysodon Batsch', 'Hygrophorus chrysodon var. leucodon Alb. & Schwein.'],
  }), [
    'Agaricus chrysodon Batsch',
    'Hygrophorus chrysodon var. leucodon Alb. & Schwein.',
  ]);
  assert.deepEqual(synonymsFrom({
    homotypic: [],
    heterotypic: [],
    unclassified: ['Polyporus chioneus Fr.'],
  }), [
    'Polyporus chioneus Fr.',
  ]);
});

test('the index lists masked documents and a species page reads one record', async () => {
  resetRemoteCatalog();
  const pages = {
    species: {
      documents: [
        {
          name: 'projects/abshrooms-a9d4c/databases/(default)/documents/species/Boletus%20edulis',
          fields: {
            id: { integerValue: '0' },
            name: { stringValue: 'Boletus edulis' },
            edibility: { stringValue: 'choice' },
            hymenium: { stringValue: 'tubes' },
            taxonomy: { mapValue: { fields: { family: { stringValue: 'Boletaceae' }, genus: { stringValue: 'Boletus' }, order: { stringValue: 'Boletales' } } } },
          },
        },
      ],
    },
    synonyms: {
      documents: [
        {
          name: 'projects/abshrooms-a9d4c/databases/(default)/documents/synonyms/Boletus%20edulis',
          fields: {
            homotypic: { arrayValue: { values: [{ mapValue: { fields: { name: { stringValue: 'Leccinum edule' }, author: { stringValue: '(Bull.) Gray' } } } }] } },
          },
        },
      ],
    },
    'translations/en/species': {
      documents: [
        {
          name: 'projects/abshrooms-a9d4c/databases/(default)/documents/translations/en/species/Boletus%20edulis',
          fields: { label: { stringValue: 'penny bun' }, names: { arrayValue: { values: [{ stringValue: 'cep' }] } } },
        },
      ],
    },
  };
  const docs = {
    'species/Boletus edulis': {
      fields: {
        sourceUrls: { arrayValue: { values: [{ stringValue: 'https://www.indexfungorum.org/Names/NamesRecord.asp?RecordID=356530' }] } },
        figures: { arrayValue: { values: [] } },
      },
    },
    'translations/en/species/Boletus edulis': {
      fields: {
        description: { stringValue: 'A large mushroom.' },
        sourceUrls: { arrayValue: { values: [{ stringValue: 'https://en.wikipedia.org/wiki/Boletus_edulis' }] } },
      },
    },
  };
  function fakeFetch(url) {
    const text = String(url);
    if (text.includes('/species/Boletus%20edulis') && !text.includes('?')) {
      const key = text.includes('/translations/')
        ? 'translations/en/species/Boletus edulis'
        : 'species/Boletus edulis';
      return Promise.resolve({ ok: true, status: 200, json: async () => docs[key] });
    }
    const path = text.includes('/synonyms')
      ? 'synonyms'
      : text.includes('/translations/')
        ? 'translations/en/species'
        : 'species';
    return Promise.resolve({ ok: true, status: 200, json: async () => pages[path] });
  }

  const rows = await listDocuments('species', ['name'], fakeFetch);
  assert.equal(rows[0].id, 'Boletus edulis');
  const index = await loadIndex('en', fakeFetch);
  assert.equal(index.length, 1);
  assert.equal(index[0].label.en, 'penny bun');
  assert.equal(index[0].synonyms[0].name, 'Leccinum edule');
  await loadDetail(index[0], 'en', fakeFetch);
  assert.equal(index[0].text.en.description, 'A large mushroom.');
  assert.ok(index[0].sources.en.some((url) => url.includes('wikipedia')));
  resetRemoteCatalog();
});
