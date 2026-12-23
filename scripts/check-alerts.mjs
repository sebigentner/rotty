import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const SEEN_FILE = path.join(DATA_DIR, 'seen-litters.json');

function haversineKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function run() {
  const litters = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'litters.json'), 'utf8'));
  let seenIds = new Set();
  let hadSeenFile = false;
  try {
    seenIds = new Set(JSON.parse(await fs.readFile(SEEN_FILE, 'utf8')));
    hadSeenFile = true;
  } catch {
    hadSeenFile = false;
  }

  const allIds = litters.map(l => l.id);
  await fs.writeFile(SEEN_FILE, JSON.stringify(allIds, null, 2), 'utf8');

  if (!hadSeenFile) {
    console.log(`Initiales seen-litters.json mit ${allIds.length} Deckakten angelegt.`);
    return;
  }

  let newLitters = litters.filter(l => !seenIds.has(l.id));
  if (newLitters.length === 0) {
    console.log('Keine neuen Deckakte seit dem letzten Lauf.');
    return;
  }

  // Optional radius filter via repo variables ALERT_PLZ & ALERT_RADIUS_KM
  const alertPlz = (process.env.ALERT_PLZ || '').trim();
  const alertRadiusKm = Number(process.env.ALERT_RADIUS_KM || 0);
  if (alertPlz && alertRadiusKm > 0) {
    const cache = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'plz-cache.json'), 'utf8').catch(() => '{}'));
    let center = cache[alertPlz] || cache[`AT:${alertPlz}`] || cache[`CH:${alertPlz}`];
    if (!center && /^\d{4,5}$/.test(alertPlz)) {
      const country = alertPlz.length === 5 ? 'de' : 'at';
      const r = await fetch(`https://api.zippopotam.us/${country}/${alertPlz}`).catch(() => null);
      if (r && r.ok) {
        const d = await r.json();
        const p = d.places?.[0];
        if (p) center = { lat: Number(p.latitude), lng: Number(p.longitude) };
      }
    }
    if (center) {
      newLitters = newLitters.filter(l => {
        const d = haversineKm(center.lat, center.lng, l.lat, l.lng);
        return d != null && d <= alertRadiusKm;
      });
    }
  }

  if (newLitters.length === 0) {
    console.log('Neue Deckakte gefunden, aber keiner im konfigurierten Umkreis.');
    return;
  }

  const lines = newLitters.slice(0, 20).map(l =>
    `- **${l.breederName || `ADRK-Züchter in ${l.ort}`}** (${l.plz} ${l.ort}) · Deckdatum: ${l.deckdatum} · Erw. Wurf: **${l.expectedBirth}** · ${l.sire.name} × ${l.dam.name || 'Hündin'}`
  );
  const body = [
    `${newLitters.length} neue Wurfplanung(en) gefunden:`,
    '',
    ...lines,
    '',
    '👉 Live-Karte: https://sebigentner.github.io/rotty/'
  ].join('\n');

  // 1. Optional webhook (Discord / Slack / ntfy)
  const webhookUrl = (process.env.ALERT_WEBHOOK_URL || '').trim();
  if (webhookUrl) {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: body, text: body })
    }).catch(err => console.warn('Webhook-Fehler:', err.message));
  }

  // 2. GitHub Issue alert (triggers GitHub email notification automatically)
  const ghToken = (process.env.GITHUB_TOKEN || '').trim();
  const repo = (process.env.GITHUB_REPOSITORY || '').trim();
  if (ghToken && repo) {
    const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ghToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'rotty-alert-bot',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: `Neue Rottweiler-Wurfplanung (${newLitters.length}×)`,
        body,
        labels: ['wurf-alert']
      })
    });
    console.log('GitHub Issue Alert Status:', res.status);
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
