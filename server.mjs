import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runSync } from './scripts/sync-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const PORT = Number(process.env.PORT || 3456);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readJsonSafe(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(path.join(DATA_DIR, file), 'utf8'));
  } catch {
    return fallback;
  }
}

async function extractContactInfo(adrkUrl, rwUrl) {
  const result = { emails: [], phones: [], websites: [], owner: null };
  const emailSet = new Set();
  const phoneSet = new Set();
  const webSet = new Set();

  const skipDomains = /adrk\.de|adrk-shop\.de|rottweiler\.de|dogweb\.|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|tiktok\.com|google|gstatic|googletagmanager|doubleclick|schema\.org|w3\.org|ogp\.me|gmpg\.org|wordpress\.org|joomla\.org|addtoany|jquery|jsdelivr|unpkg|leaflet|openstreetmap|fontawesome|cookie|consent|datenschutz|impressum|caniva\.com|working-dog/i;

  async function isLiveWebsite(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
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

  async function scanPage(url) {
    if (!url || !/^https:\/\/(adrk\.de|www\.rottweiler\.de)\//i.test(url)) return;
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!r.ok) return;
      const html = await r.text();

      for (const m of html.matchAll(/href=["']mailto:([^"'?]+)/gi)) {
        const em = m[1].trim();
        if (em && !/info@adrk|info@rottweiler|datenschutz|webmaster/i.test(em)) emailSet.add(em);
      }
      for (const m of html.matchAll(/href=["']tel:([^"']+)/gi)) {
        phoneSet.add(m[1].trim());
      }
      for (const m of html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)) {
        const u = m[1].trim();
        if (!skipDomains.test(u) && !/\.(css|js|png|jpg|jpeg|webp|svg|ico|woff2?)(\?|$)/i.test(u)) {
          webSet.add(u);
        }
      }
      // Also look for plain text email in article body
      const stripped = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ');
      for (const m of stripped.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)) {
        const em = m[0];
        if (!/info@adrk|info@rottweiler|datenschutz|webmaster|example\./i.test(em)) emailSet.add(em);
      }
    } catch {
      // ignore fetch error
    }
  }

  await Promise.all([scanPage(rwUrl), scanPage(adrkUrl)]);
  const candidateWebs = [...webSet].slice(0, 6);
  const checkedWebs = await Promise.all(candidateWebs.map(async u => ((await isLiveWebsite(u)) ? u : null)));
  result.emails = [...emailSet].slice(0, 3);
  result.phones = [...phoneSet].slice(0, 3);
  result.websites = checkedWebs.filter(Boolean).slice(0, 3);
  return result;
}

async function geocodeQuery(q) {
  const clean = (q || '').trim();
  if (!clean) return null;

  // 1. Check 5-digit PLZ in cache or zippopotam
  if (/^\d{5}$/.test(clean)) {
    const cache = await readJsonSafe('plz-cache.json', {});
    if (cache[clean]) {
      return { lat: cache[clean].lat, lng: cache[clean].lng, label: `${clean} ${cache[clean].ort || ''}`.trim() };
    }
    try {
      const r = await fetch(`https://api.zippopotam.us/de/${clean}`, { headers: { 'User-Agent': UA } });
      if (r.ok) {
        const data = await r.json();
        const p = data.places?.[0];
        if (p) {
          return { lat: Number(p.latitude), lng: Number(p.longitude), label: `${clean} ${p['place name']}` };
        }
      }
    } catch {
      // fallback to nominatim
    }
  }

  // 2. Try matching city name against local plz-cache first for instant offline response
  const cache = await readJsonSafe('plz-cache.json', {});
  const lower = clean.toLowerCase();
  for (const [plz, info] of Object.entries(cache)) {
    if (info.ort && info.ort.toLowerCase() === lower) {
      return { lat: info.lat, lng: info.lng, label: `${plz} ${info.ort}` };
    }
  }

  // 3. Fallback to OpenStreetMap Nominatim
  try {
    const url = `https://nominatim.openstreetmap.org/search?countrycodes=de&format=json&limit=1&q=${encodeURIComponent(clean)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'RottyZuechterFinder/1.0' } });
    if (r.ok) {
      const arr = await r.json();
      if (arr[0]) {
        return {
          lat: Number(arr[0].lat),
          lng: Number(arr[0].lon),
          label: arr[0].display_name.split(',').slice(0, 2).join(', ')
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/data' && req.method === 'GET') {
      const [meta, breeders, litters] = await Promise.all([
        readJsonSafe('meta.json', {}),
        readJsonSafe('breeders.json', []),
        readJsonSafe('litters.json', [])
      ]);
      return sendJson(res, 200, { meta, breeders, litters });
    }

    if (pathname === '/api/sync' && req.method === 'POST') {
      const meta = await runSync();
      return sendJson(res, 200, { ok: true, meta });
    }

    if (pathname === '/api/geocode' && req.method === 'GET') {
      const q = url.searchParams.get('q') || '';
      const result = await geocodeQuery(q);
      if (!result) return sendJson(res, 404, { error: 'Ort oder PLZ nicht gefunden.' });
      return sendJson(res, 200, result);
    }

    if (pathname === '/api/breeder-contact' && req.method === 'GET') {
      const adrkUrl = url.searchParams.get('adrkUrl') || '';
      const rwUrl = url.searchParams.get('rwUrl') || '';
      const contact = await extractContactInfo(adrkUrl, rwUrl);
      return sendJson(res, 200, contact);
    }

    // Static file serving
    const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const safePath = path.normalize(path.join(PUBLIC_DIR, relPath));
    if (!safePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    const content = await fs.readFile(safePath);
    const ext = path.extname(safePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    return res.end(content);
  } catch (err) {
    if (err.code === 'ENOENT') {
      res.writeHead(404);
      return res.end('Not Found');
    }
    console.error(err);
    return sendJson(res, 500, { error: 'Serverfehler' });
  }
});

server.listen(PORT, () => {
  console.log(`Rotty Züchter-Portal läuft auf http://localhost:${PORT}`);
});
