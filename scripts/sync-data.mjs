import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const ROTTWEILER_DE_STATES = [
  { name: 'Baden-Württemberg', slug: 'baden-wuerttemberg', country: 'DE' },
  { name: 'Bayern', slug: 'bayern', country: 'DE' },
  { name: 'Berlin', slug: 'berlin', country: 'DE' },
  { name: 'Brandenburg', slug: 'brandenburg', country: 'DE' },
  { name: 'Hamburg', slug: 'hamburg', country: 'DE' },
  { name: 'Hessen', slug: 'hessen', country: 'DE' },
  { name: 'Mecklenburg-Vorpommern', slug: 'mecklenburg-vorpommern', country: 'DE' },
  { name: 'Niedersachsen', slug: 'niedersachsen', country: 'DE' },
  { name: 'Nordrhein-Westfalen', slug: 'nordrhein-westfalen', country: 'DE' },
  { name: 'Rheinland-Pfalz', slug: 'rheinland-pfalz', country: 'DE' },
  { name: 'Saarland', slug: 'saarland', prefix: 'im', country: 'DE' },
  { name: 'Sachsen', slug: 'sachsen', country: 'DE' },
  { name: 'Sachsen-Anhalt', slug: 'sachsen-anhalt', country: 'DE' },
  { name: 'Schleswig-Holstein', slug: 'schleswig-holstein', country: 'DE' },
  { name: 'Thüringen', slug: 'thueringen', country: 'DE' },
  { name: 'Österreich', slug: 'oesterreich', country: 'AT' },
  { name: 'Schweiz', slug: 'schweiz', prefix: 'in-der', country: 'CH' }
];

const PLZ_STATE_FALLBACK = {
  '0': 'Sachsen / Sachsen-Anhalt / Thüringen',
  '1': 'Berlin / Brandenburg / Mecklenburg-Vorpommern',
  '2': 'Hamburg / Niedersachsen / Schleswig-Holstein / Bremen',
  '3': 'Niedersachsen / Hessen / Sachsen-Anhalt',
  '4': 'Nordrhein-Westfalen / Niedersachsen',
  '5': 'Nordrhein-Westfalen / Rheinland-Pfalz',
  '6': 'Hessen / Rheinland-Pfalz / Saarland',
  '7': 'Baden-Württemberg',
  '8': 'Bayern / Baden-Württemberg',
  '9': 'Bayern / Thüringen'
};

function decodeHtml(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&auml;/g, 'ä').replace(/&Auml;/g, 'Ä')
    .replace(/&ouml;/g, 'ö').replace(/&Ouml;/g, 'Ö')
    .replace(/&uuml;/g, 'ü').replace(/&Uuml;/g, 'Ü')
    .replace(/&szlig;/g, 'ß')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html = '') {
  return decodeHtml(html.replace(/<[^>]+>/g, ' '));
}

function normalizeKennel(name = '') {
  return name
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/\b(von der|vom|von|aus der|aus dem|zu|der|die|das)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function parseGermanDate(str) {
  const m = str.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function parseCountry(landRaw = '') {
  const s = landRaw.trim().toLowerCase();
  if (/^(deutschland|d|de)$/.test(s)) return 'DE';
  if (/^(österreich|oesterreich|austria|a|at)$/.test(s)) return 'AT';
  if (/^(schweiz|switzerland|ch)$/.test(s)) return 'CH';
  return null;
}

async function scrapeAdrkBreeders() {
  const url = 'https://adrk.de/index.php/de/home/zuechter/suche-zuechter';
  const html = await fetchText(url);
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  const breeders = [];
  for (const row of rows) {
    const tds = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1]);
    if (tds.length < 4) continue;
    const country = parseCountry(stripTags(tds[3]));
    if (!country) continue;
    const linkMatch = tds[0].match(/href=["']([^"']+)["']/i);
    const name = stripTags(tds[0]);
    const rawPlz = stripTags(tds[1]).replace(/\D/g, '');
    const plz = country === 'DE' ? rawPlz.padStart(5, '0').slice(0, 5) : rawPlz.slice(0, 4);
    const ort = stripTags(tds[2]);
    if (!name || (country === 'DE' && !/^\d{5}$/.test(plz)) || (country !== 'DE' && !/^\d{4}$/.test(plz))) continue;
    breeders.push({
      name,
      plz,
      ort,
      country,
      bundesland: country === 'DE' ? (PLZ_STATE_FALLBACK[plz[0]] || 'Deutschland') : (country === 'AT' ? 'Österreich' : 'Schweiz'),
      adrkMember: true,
      adrkUrl: linkMatch ? new URL(linkMatch[1], 'https://adrk.de').href : url,
      sources: ['adrk.de']
    });
  }
  return breeders;
}

async function scrapeRottweilerDeBreeders() {
  const breeders = [];
  await Promise.all(ROTTWEILER_DE_STATES.map(async (st) => {
    const prep = st.prefix || 'in';
    const url = `https://www.rottweiler.de/rottweiler-zuechter-und-welpen-${prep}-${st.slug}/`;
    try {
      const html = await fetchText(url);
      const cards = [...html.matchAll(/<a\s+class="dwz-listen__card"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
      for (const c of cards) {
        const cardUrl = c[1];
        const inner = c[2];
        const name = stripTags(inner.match(/class="dwz-listen__name"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
        const ortRaw = inner.match(/class="dwz-listen__ort"[\s\S]*?<span>([\s\S]*?)<\/span>\s*<\/span>/i)?.[1] || '';
        const ortText = stripTags(ortRaw);
        const plzRegex = st.country === 'DE' ? /\b(\d{5})\b/ : /\b(\d{4})\b/;
        const plzMatch = ortText.match(plzRegex);
        if (!name || !plzMatch) continue;
        const plz = plzMatch[1];
        const ortAfterPlz = ortText.slice(ortText.indexOf(plz) + plz.length).trim();
        const region = stripTags(inner.match(/class="dwz-listen__region"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
        const ort = ortAfterPlz.replace(region, '').trim() || region || st.name;
        const badges = [...inner.matchAll(/class="dwz-listen__badge"[^>]*>([\s\S]*?)<\/span>/gi)].map(b => stripTags(b[1]));
        breeders.push({
          name,
          plz,
          ort,
          country: st.country,
          region: region || st.name,
          bundesland: st.name,
          adrkMember: badges.some(b => /adrk/i.test(b)),
          badges,
          rottweilerDeUrl: cardUrl,
          sources: ['rottweiler.de']
        });
      }
    } catch (err) {
      console.warn(`Warnung (${st.name}):`, err.message);
    }
  }));
  return breeders;
}

async function scrapeAdrkDeckakte() {
  const now = new Date();
  const candidates = [];
  for (let offset = 0; offset <= 2; offset++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    candidates.push(`${mm}.${yyyy}`);
  }
  let html = '';
  let usedPeriod = '';
  for (const period of candidates) {
    try {
      const url = `https://adrk.de/index.php?option=com_adrkmanager&view=deckakte&tmpl=component&date=${period}`;
      const text = await fetchText(url);
      if (text.includes('tabcol')) {
        html = text;
        usedPeriod = period;
        break;
      }
    } catch {
      // try next period
    }
  }
  if (!html) return { litters: [], usedPeriod: '' };

  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  const litters = [];
  for (const row of rows) {
    const tds = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1]);
    if (tds.length < 16) continue;
    const zuchtklasse = stripTags(tds[0]);
    const deckdatumRaw = stripTags(tds[1]);
    const deckdatum = parseGermanDate(deckdatumRaw);
    if (!deckdatum) continue;

    const ruede = stripTags(tds[2]);
    const ruedeZb = stripTags(tds[3]);
    const ruedeHd = stripTags(tds[4]);
    const ruedeEd = stripTags(tds[5]);
    const ruedeDetails = stripTags(tds[6]);

    const huendin = stripTags(tds[7]);
    const huendinZb = stripTags(tds[8]);
    const huendinHd = stripTags(tds[9]);
    const huendinEd = stripTags(tds[10]);
    const huendinDetails = stripTags(tds[11]);

    const plz = stripTags(tds[12]).replace(/\D/g, '');
    const ort = stripTags(tds[13]);
    const country = parseCountry(stripTags(tds[14]));
    const kontaktId = tds[15].match(/id=['"](\d+)['"]/)?.[1] || null;
    const meldeMonat = stripTags(tds[16] || '');

    if (!country || !/^\d{4,5}$/.test(plz)) continue;
    if (/spermaversand/i.test(zuchtklasse) && !huendin) continue;

    const expectedBirth = addDays(deckdatum, 63);
    const expectedHandover = addDays(expectedBirth, 56);

    litters.push({
      id: `adrk-${deckdatum}-${country}-${plz}-${ruedeZb || huendinZb || litters.length}`,
      source: 'adrk.de',
      country,
      zuchtklasse,
      deckdatum,
      expectedBirth,
      expectedHandover,
      meldeMonat,
      sire: { name: ruede, zbNr: ruedeZb, hd: ruedeHd, ed: ruedeEd, details: ruedeDetails },
      dam: { name: huendin, zbNr: huendinZb, hd: huendinHd, ed: huendinEd, details: huendinDetails },
      plz,
      ort,
      kontaktId,
      adrkDeckakteUrl: `https://adrk.de/index.php?option=com_adrkmanager&view=deckakte&tmpl=component&date=${usedPeriod}`
    });
  }
  return { litters, usedPeriod };
}

function mergeBreeders(adrkList, rwList) {
  const map = new Map();
  for (const b of [...adrkList, ...rwList]) {
    const key = `${b.country || 'DE'}:${b.plz}:${normalizeKennel(b.name)}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        id: `br-${b.country || 'DE'}-${b.plz}-${normalizeKennel(b.name).slice(0, 16) || Math.random().toString(36).slice(2, 7)}`,
        name: b.name,
        plz: b.plz,
        ort: b.ort,
        country: b.country || 'DE',
        region: b.region || '',
        bundesland: b.bundesland,
        adrkMember: Boolean(b.adrkMember),
        badges: b.badges || (b.adrkMember ? ['ADRK'] : []),
        adrkUrl: b.adrkUrl || null,
        rottweilerDeUrl: b.rottweilerDeUrl || null,
        sources: [...new Set(b.sources)]
      });
    } else {
      existing.adrkMember = existing.adrkMember || Boolean(b.adrkMember);
      existing.adrkUrl = existing.adrkUrl || b.adrkUrl || null;
      existing.rottweilerDeUrl = existing.rottweilerDeUrl || b.rottweilerDeUrl || null;
      if (b.bundesland && existing.bundesland.includes('/')) existing.bundesland = b.bundesland;
      if (b.region && !existing.region) existing.region = b.region;
      existing.sources = [...new Set([...existing.sources, ...b.sources])];
      if (existing.adrkMember && !existing.badges.includes('ADRK')) existing.badges.unshift('ADRK');
    }
  }
  return [...map.values()].sort((a, b) => a.plz.localeCompare(b.plz) || a.name.localeCompare(b.name, 'de'));
}

async function geocodePlzs(entries, cachePath) {
  let cache = {};
  try {
    cache = JSON.parse(await fs.readFile(cachePath, 'utf8'));
  } catch {
    cache = {};
  }
  const missingMap = new Map();
  for (const { country = 'DE', plz } of entries) {
    if (!/^\d{4,5}$/.test(plz)) continue;
    const cacheKey = country === 'DE' ? plz : `${country}:${plz}`;
    if (!cache[cacheKey]) missingMap.set(cacheKey, { country, plz, cacheKey });
  }
  const missing = [...missingMap.values()];
  console.log(`Geocoding ${missing.length} neue PLZs (${Object.keys(cache).length} im Cache)...`);

  const CONCURRENCY = 8;
  let idx = 0;
  async function worker() {
    while (idx < missing.length) {
      const { country, plz, cacheKey } = missing[idx++];
      try {
        const res = await fetch(`https://api.zippopotam.us/${country.toLowerCase()}/${plz}`, { headers: { 'User-Agent': UA } });
        if (res.ok) {
          const data = await res.json();
          const place = data.places?.[0];
          if (place) {
            cache[cacheKey] = {
              lat: Number(place.latitude),
              lng: Number(place.longitude),
              ort: place['place name'],
              bundesland: place.state || (country === 'AT' ? 'Österreich' : 'Schweiz')
            };
          }
        }
      } catch {
        // ignore transient error
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await fs.writeFile(cachePath, JSON.stringify(cache, null, 2), 'utf8');
  return cache;
}

const SKIP_CONTACT_DOMAINS = /adrk\.de|adrk-shop\.de|rottweiler\.de|dogweb\.|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|tiktok\.com|google|gstatic|googletagmanager|doubleclick|schema\.org|w3\.org|ogp\.me|gmpg\.org|wordpress\.org|joomla\.org|addtoany|jquery|jsdelivr|unpkg|leaflet|openstreetmap|fontawesome|cookie|consent|datenschutz|impressum|caniva\.com|working-dog/i;

async function isLiveWebsite(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    let r = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: controller.signal, headers: { 'User-Agent': UA } });
    if (r.status === 405 || r.status === 403) {
      r = await fetch(url, { method: 'GET', redirect: 'follow', signal: controller.signal, headers: { 'User-Agent': UA } });
    }
    return r.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function enrichBreederContacts(breeders) {
  console.log(`Sammle öffentliche Kontaktdaten für ${breeders.length} Züchter...`);
  const CONCURRENCY = 10;
  let idx = 0;

  async function scanUrl(url, emailSet, phoneSet, webSet) {
    if (!url) return;
    try {
      const html = await fetchText(url);
      for (const m of html.matchAll(/href=["']mailto:([^"'?]+)/gi)) {
        const em = m[1].trim();
        if (em && !/info@adrk|info@rottweiler|datenschutz|webmaster/i.test(em)) emailSet.add(em);
      }
      for (const m of html.matchAll(/href=["']tel:([^"']+)/gi)) {
        phoneSet.add(m[1].trim());
      }
      for (const m of html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)) {
        const u = m[1].trim();
        if (!SKIP_CONTACT_DOMAINS.test(u) && !/\.(css|js|png|jpg|jpeg|webp|svg|ico|woff2?)(\?|$)/i.test(u)) {
          webSet.add(u);
        }
      }
      const stripped = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ');
      for (const m of stripped.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)) {
        const em = m[0];
        if (!/info@adrk|info@rottweiler|datenschutz|webmaster|example\./i.test(em)) emailSet.add(em);
      }
    } catch {
      // ignore transient errors
    }
  }

  async function worker() {
    while (idx < breeders.length) {
      const b = breeders[idx++];
      const emailSet = new Set();
      const phoneSet = new Set();
      const webSet = new Set();
      await Promise.all([
        scanUrl(b.rottweilerDeUrl, emailSet, phoneSet, webSet),
        scanUrl(b.adrkUrl, emailSet, phoneSet, webSet)
      ]);
      const candidates = [...webSet].slice(0, 4);
      const checked = await Promise.all(candidates.map(async u => ((await isLiveWebsite(u)) ? u : null)));
      b.contact = {
        emails: [...emailSet].slice(0, 3),
        phones: [...phoneSet].slice(0, 3),
        websites: checked.filter(Boolean).slice(0, 3)
      };
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}

function linkLittersToBreeders(litters, breeders) {
  const byPlz = new Map();
  const byNorm = new Map();
  for (const b of breeders) {
    if (!byPlz.has(b.plz)) byPlz.set(b.plz, []);
    byPlz.get(b.plz).push(b);
    const norm = normalizeKennel(b.name);
    if (norm.length >= 4) byNorm.set(norm, b);
  }
  for (const l of litters) {
    const candidates = byPlz.get(l.plz) || [];
    const damNorm = normalizeKennel(l.dam.name);
    let matched = candidates.find(b => {
      const bn = normalizeKennel(b.name);
      return bn.length >= 4 && damNorm.includes(bn);
    });
    if (!matched && damNorm.length >= 4) {
      for (const [norm, b] of byNorm.entries()) {
        if (damNorm.endsWith(norm) || damNorm.includes(norm)) {
          matched = b;
          break;
        }
      }
    }
    if (!matched && candidates.length === 1) matched = candidates[0];
    if (matched) {
      l.breederId = matched.id;
      l.breederName = matched.name;
      l.adrkUrl = matched.adrkUrl;
      l.rottweilerDeUrl = matched.rottweilerDeUrl;
    }
  }
}

export async function runSync() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  console.log('Lade Daten von adrk.de und rottweiler.de...');
  const [adrkBreeders, rwBreeders, deckData] = await Promise.all([
    scrapeAdrkBreeders(),
    scrapeRottweilerDeBreeders(),
    scrapeAdrkDeckakte()
  ]);

  console.log(`Gefunden: ${adrkBreeders.length} ADRK-Züchter, ${rwBreeders.length} rottweiler.de-Einträge, ${deckData.litters.length} deutsche Deckakte.`);

  const breeders = mergeBreeders(adrkBreeders, rwBreeders);
  const allEntries = [
    ...breeders.map(b => ({ country: b.country || 'DE', plz: b.plz })),
    ...deckData.litters.map(l => ({ country: l.country || 'DE', plz: l.plz }))
  ];
  const plzCache = await geocodePlzs(allEntries, path.join(DATA_DIR, 'plz-cache.json'));

  for (const b of breeders) {
    const cacheKey = (b.country && b.country !== 'DE') ? `${b.country}:${b.plz}` : b.plz;
    const geo = plzCache[cacheKey];
    if (geo) {
      b.lat = geo.lat;
      b.lng = geo.lng;
      if (geo.bundesland && b.bundesland.includes('/')) b.bundesland = geo.bundesland;
    }
  }

  for (const l of deckData.litters) {
    const cacheKey = (l.country && l.country !== 'DE') ? `${l.country}:${l.plz}` : l.plz;
    const geo = plzCache[cacheKey];
    if (geo) {
      l.lat = geo.lat;
      l.lng = geo.lng;
      l.bundesland = geo.bundesland;
    }
  }

  await enrichBreederContacts(breeders);
  linkLittersToBreeders(deckData.litters, breeders);

  const meta = {
    syncedAt: new Date().toISOString(),
    breederCount: breeders.length,
    litterCount: deckData.litters.length,
    deckaktePeriod: deckData.usedPeriod,
    sources: [
      { name: 'ADRK e.V.', url: 'https://adrk.de/index.php/de/' },
      { name: 'Rottweiler.de', url: 'https://www.rottweiler.de/rottweiler-zuechter-und-welpen-in-deutschland/' },
      { name: 'Deine-Tierwelt (Direktsuche)', url: 'https://www.deine-tierwelt.de/kleinanzeigen/rottweiler-c79108/' }
    ]
  };

  await Promise.all([
    fs.writeFile(path.join(DATA_DIR, 'breeders.json'), JSON.stringify(breeders, null, 2), 'utf8'),
    fs.writeFile(path.join(DATA_DIR, 'litters.json'), JSON.stringify(deckData.litters, null, 2), 'utf8'),
    fs.writeFile(path.join(DATA_DIR, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
  ]);

  console.log(`Fertig! ${breeders.length} Züchter & ${deckData.litters.length} Deckakte/Wurfplanungen gespeichert.`);
  return meta;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runSync().catch(err => {
    console.error('Sync fehlgeschlagen:', err);
    process.exit(1);
  });
}
