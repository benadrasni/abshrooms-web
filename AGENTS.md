# Agent notes — abshrooms-web

Public field guide at https://whatsthatmushroom.app/ (also https://abshrooms-a9d4c.web.app/). Vite. The pages are HTML strings from `catalog.js`. Repo: `~/whatsthatmushroom/web`.

The browser reads the catalog from Firestore. A masked list of `species`, `translations/{lang}/species` (label and names only), and `synonyms` fills the lists, search, and the identify page. Opening a species reads that one `species` document and `translations/{lang}/species/{Latin}`, plus the English text when that language has no body. `copy.js` holds the interface strings for 35 languages. `taxa.js` holds rank vernaculars. `species.js` is gitignored. It stays on the machine that builds the HTML shells and runs the catalog tests, and it is not part of the browser bundle. `catalog.js` is the pages: it exports `LANGS`, `COPY`, and `CATALOG`. English is unprefixed. Every other code in `LANGS` is a path prefix (`/sk/...`).

A new language is one object in `copy.js`: `code`, `name`, a BCP 47 `locale`, `dir` (`ltr` or `rtl`), and `plural`, a function of a count that returns `one`, `two`, `few`, `many`, or `zero`. `countLabel` is that category's line with `{n}` filled in. Slovak, Czech, Polish, Ukrainian, and Russian set `lower` so a stored capital is shown in lowercase. Dates, name order, text direction, and `og:locale` read the same object. Species text for that language is `text.{code}` on each species. `scripts/generate_seo.js` reads `LANGS` and writes one HTML shell per home, families, genera, identify, about, family, genus, and species URL, plus `sitemap.xml` and `404.html`. Hosting serves that file with status 404 when no file matches. The Vite dev server still falls back to `index.html`.

## Deploy Hosting

Only when the user asks to deploy the website. From this directory:

```bash
npm run build
firebase deploy --only hosting --project abshrooms-a9d4c --non-interactive
```

`npm run build` is `vite build` then `scripts/generate_seo.js`. Output is `build/`. `.firebaserc` project is `abshrooms-a9d4c`. Confirm a species shell such as `/mushroom/Boletus%20edulis/` serves that species title on https://abshrooms-a9d4c.web.app and https://whatsthatmushroom.app.

Do not deploy database rules or Storage from this repo.
