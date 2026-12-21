import { LANGS } from '../copy.js';

export const IOS_APP_ID = '6826707489';

const SITE = 'https://whatsthatmushroom.app';
const LANG_PREFIX = new Set(LANGS.map((item) => item.code).filter((code) => code !== 'en'));

// A species, genus, or family URL on this site:
// /mushroom/<slug>/ or /<lang>/genus/<slug>/. Returns that URL, or null.
// The banner is formatted from the URL that passed. The indexes stay closed.
function guideUrl(canonicalUrl) {
  const raw = String(canonicalUrl || '');
  if (raw.includes('?') || raw.includes('#')) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.origin !== SITE || url.username || url.password) return null;
  const match = url.pathname.match(
    /^\/(?:([^/]+)\/)?(mushroom|genus|family)\/([^/]+)\/$/,
  );
  if (!match || (match[1] && !LANG_PREFIX.has(match[1]))) return null;
  return url;
}

export function appleSmartBanner(canonicalUrl) {
  const url = guideUrl(canonicalUrl);
  const id = `app-id=${IOS_APP_ID}`;
  return url ? `${id}, app-argument=${url.origin}${url.pathname}` : id;
}
