import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { hreflangTags, inject, jsonLdScript, langTag, renderNotFound, sitemapXml } from './generate_seo.js';
import { COPY, viewModel } from '../catalog.js';

const TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <title>What's that mushroom?</title>
  <meta name="description" content="A field guide to mushrooms.">
</head>
<body>
  <div id="app"></div>
  <script type="module" src="/assets/index.js"></script>
</body>
</html>
`;

test('app-ads.txt authorizes the AdMob publishers at the site root', () => {
  const text = fs.readFileSync(new URL('../public/app-ads.txt', import.meta.url), 'utf8');
  const lines = text.split('\n').filter((line) => line.length > 0);
  assert.equal(text.includes('\r'), false);
  assert.equal(text.endsWith('\n'), true);
  assert.equal(lines.length, 65);
  assert.equal(lines[0], 'google.com, pub-9168609554680870, DIRECT, f08c47fec0942fa0');
  assert.equal(lines.includes('google.com, pub-4417568961191754, DIRECT, f08c47fec0942fa0'), false);
  assert.equal(lines.includes('facebook.com, 4375977579095780, DIRECT, c3e20eee3f780d68'), true);
  assert.equal(lines.includes('applovin.com, 14a548bbdba6c5ed4fab178013d2af86, DIRECT'), true);
  assert.equal(lines.at(-1), 'rubiconproject.com, 17328, RESELLER, 0bfd66d529a55807');
});

test('hosting does not rewrite unknown paths onto the app shell', () => {
  const hosting = JSON.parse(fs.readFileSync(new URL('../firebase.json', import.meta.url), 'utf8')).hosting;
  assert.equal(hosting.public, 'build');
  assert.equal(Object.hasOwn(hosting, 'rewrites'), false);
  assert.equal(hosting.redirects[0].source, '/en');
  assert.equal(hosting.redirects[0].destination, '/');
  assert.ok(
    hosting.redirects.some(
      (rule) => rule.source === '/zh_CN' && rule.destination === '/zh-hans/' && rule.type === 301
    )
  );
  assert.ok(
    hosting.redirects.some(
      (rule) =>
        rule.source === '/zh_CN/:path*' && rule.destination === '/zh-hans/:path/' && rule.type === 301
    )
  );
});

test('the generated 404 shell is a real not-found page', () => {
  const html = renderNotFound(TEMPLATE);
  assert.match(html, /<title>What's that mushroom\?<\/title>/);
  assert.match(html, /name="description" content="That page is not in the catalog\."/);
  const missing = viewModel({ lang: 'en', view: 'missing', search: '' });
  assert.equal(missing.description, COPY.en.missing);
  assert.equal(viewModel({ lang: 'sk', view: 'missing', search: '' }).description, COPY.sk.missing);
  assert.match(html, /name="robots" content="noindex"/);
  assert.match(html, /<div id="app"><\/div><noscript><p>That page is not in the catalog\.<\/p><\/noscript>/);
  assert.match(html, /src="\/assets\/index\.js"/);
  assert.equal(html.includes('rel="canonical"'), false);
  assert.equal(html.includes('hreflang'), false);
  assert.equal(html.includes('og:url'), false);
});

test('the sitemap lists each url once and leaves hreflang on the html shells', () => {
  const xml = sitemapXml([
    { lang: 'en', parts: ['mushroom', 'Boletus edulis'] },
    { lang: 'sk', parts: ['mushroom', 'Boletus edulis'] },
  ]);
  assert.match(xml, /<loc>https:\/\/whatsthatmushroom\.app\/mushroom\/Boletus%20edulis\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/whatsthatmushroom\.app\/sk\/mushroom\/Boletus%20edulis\/<\/loc>/);
  assert.equal(xml.includes('xhtml'), false);
  assert.equal(xml.includes('hreflang'), false);
});

test('json-ld escapes < and unicode line separators', () => {
  const value = { name: '</script><img src=x onerror=alert(1)>', note: 'a\u2028b\u2029c' };
  const script = jsonLdScript(value);
  const inner = script.slice(script.indexOf('>') + 1, script.lastIndexOf('<'));
  assert.equal(inner.includes('<'), false);
  assert.equal(inner.includes('\u2028'), false);
  assert.equal(inner.includes('\u2029'), false);
  assert.match(inner, /\\u003c/);
  assert.deepEqual(JSON.parse(inner), value);
});

test('the content security policy allows json-ld, list styles, and self-hosted fonts', () => {
  const hosting = JSON.parse(fs.readFileSync(new URL('../firebase.json', import.meta.url), 'utf8')).hosting;
  const headers = hosting.headers.flatMap((group) => group.headers);
  const csp = headers.find((header) => header.key === 'Content-Security-Policy').value;
  assert.match(csp, /font-src 'self'/);
  assert.match(csp, /style-src 'self' 'unsafe-inline'/);
  assert.match(csp, /script-src-attr 'none'/);
  assert.match(csp, /connect-src [^;]*https:\/\/www\.cloudflare\.com/);
  assert.match(csp, /connect-src [^;]*https:\/\/firestore\.googleapis\.com/);
  assert.match(csp, /img-src [^;]*https:\/\/firebasestorage\.googleapis\.com/);
  assert.doesNotMatch(csp, /https:\/\/\*\.cloudflare\.com/);
  assert.doesNotMatch(csp, /fonts\.googleapis\.com/);
  assert.match(csp, /connect-src[^;]* https:\/\/analytics\.google\.com /);
  const directives = new Map();
  csp.split(';').forEach((part) => {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length) directives.set(tokens[0], tokens.slice(1));
  });
  const elementSources = directives.get('script-src-elem') || [];
  const blocksInline = elementSources.some((source) =>
    source === "'strict-dynamic'" || /^(?:'?)(?:nonce|sha256|sha384|sha512)-/.test(source)
  );
  assert.equal(elementSources.includes("'unsafe-inline'"), true);
  assert.equal(blocksInline, false);
  assert.match(viewModel({ lang: 'en', view: 'home', search: '' }).html, /style="--list-n: /);
  const families = viewModel({ lang: 'en', view: 'families', search: '' }).html;
  assert.match(families, /class="tile-icon"/);
  assert.doesNotMatch(families, /\son\w+=/);
  const catalog = fs.readFileSync(new URL('../catalog.js', import.meta.url), 'utf8');
  assert.match(catalog, /addEventListener\(\s*"error"/);
  assert.doesNotMatch(catalog, /onerror=/);
  assert.match(catalog, /src="' \+ esc\(species\.plateGrid\) \+ '"/);
  assert.match(catalog, /src="' \+ esc\(list\.cover\.plateGrid\) \+ '"/);
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
  assert.match(css, /\/fonts\/source-sans-3-v20-roman-cyrillic\.woff2/);
  assert.match(css, /\/fonts\/source-sans-3-v20-italic-cyrillic\.woff2/);
  assert.match(css, /U\+0400-045F/);
  assert.equal(fs.existsSync(new URL('../public/fonts/source-sans-3-v20-roman-cyrillic.woff2', import.meta.url)), true);
  assert.equal(fs.existsSync(new URL('../public/fonts/fraunces-v38-roman-latin.woff2', import.meta.url)), true);
  assert.doesNotMatch(css, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
});

test('a species, genus, or family shell hands its URL to the Smart App Banner', () => {
  const template = TEMPLATE.replace(
    '<title>',
    '<meta name="apple-itunes-app" content="app-id=6826707489">\n  <title>',
  );
  function banner(parts, url) {
    const shell = inject(template, {
      lang: 'en',
      parts,
      langs: ['en'],
      url,
      title: 'Title',
      description: 'Text',
    });
    const match = shell.match(/apple-itunes-app" content="([^"]*)"/);
    assert.ok(match);
    return match[1];
  }
  assert.equal(
    banner(['genus', 'Boletus'], 'https://whatsthatmushroom.app/genus/Boletus/'),
    'app-id=6826707489, app-argument=https://whatsthatmushroom.app/genus/Boletus/',
  );
  assert.equal(
    banner(['family', 'Boletaceae'], 'https://whatsthatmushroom.app/family/Boletaceae/'),
    'app-id=6826707489, app-argument=https://whatsthatmushroom.app/family/Boletaceae/',
  );
  assert.equal(
    banner(
      ['mushroom', 'Boletus edulis'],
      'https://whatsthatmushroom.app/mushroom/Boletus%20edulis/',
    ),
    'app-id=6826707489, app-argument=https://whatsthatmushroom.app/mushroom/Boletus%20edulis/',
  );
  assert.equal(banner([], 'https://whatsthatmushroom.app/'), 'app-id=6826707489');
});

test('Simplified Chinese uses BCP 47 zh-hans in html lang, hreflang, and json-ld', () => {
  assert.equal(langTag('zh-hans'), 'zh-hans');
  assert.equal(langTag('en'), 'en');
  assert.equal(langTag('zh'), 'zh');
  const tags = hreflangTags(['mushroom', 'Boletus edulis'], ['en', 'zh-hans', 'zh']);
  assert.ok(
    tags.includes(
      '<link rel="alternate" hreflang="zh-hans" href="https://whatsthatmushroom.app/zh-hans/mushroom/Boletus%20edulis/">'
    )
  );
  assert.equal(tags.some((tag) => tag.includes('hreflang="zh_CN"')), false);

  const shell = inject(TEMPLATE, {
    lang: 'zh-hans',
    parts: ['mushroom', 'Boletus edulis'],
    langs: ['en', 'zh-hans'],
    url: 'https://whatsthatmushroom.app/zh-hans/mushroom/Boletus%20edulis/',
    title: 'Boletus edulis — 那朵蘑菇是什么？',
    description: 'A large ectomycorrhizal mushroom.',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Taxon',
      name: 'Boletus edulis',
      inLanguage: langTag('zh-hans'),
    },
  });
  assert.match(shell, /<html lang="zh-hans" dir="ltr">/);
  assert.match(shell, /hreflang="zh-hans" href="https:\/\/whatsthatmushroom\.app\/zh-hans\/mushroom\/Boletus%20edulis\/"/);
  assert.match(shell, /"inLanguage":"zh-hans"/);
  assert.match(shell, /property="og:locale" content="zh_CN"/);
  assert.equal(shell.includes('lang="zh_CN"'), false);
  assert.equal(shell.includes('hreflang="zh_CN"'), false);
  assert.equal(shell.includes('"inLanguage":"zh_CN"'), false);
});

test('web manifest is linked and declares related apps for install detection', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  const manifest = JSON.parse(
    fs.readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8')
  );
  assert.equal(Array.isArray(manifest.related_applications), true);
  assert.ok(
    manifest.related_applications.some((app) => app.platform === 'play' && app.id === 'sk.ab.shrooms')
  );
  assert.ok(
    manifest.related_applications.some((app) => app.platform === 'itunes' && app.id === '6826707489')
  );
  const hosting = JSON.parse(fs.readFileSync(new URL('../firebase.json', import.meta.url), 'utf8')).hosting;
  const manifestHeader = hosting.headers.find((group) => group.source === '/manifest.webmanifest');
  assert.ok(manifestHeader);
  assert.equal(
    manifestHeader.headers.find((header) => header.key === 'Content-Type')?.value,
    'application/manifest+json'
  );
});
