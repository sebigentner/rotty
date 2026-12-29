const state = {
  breeders: [],
  litters: [],
  meta: {},
  center: null, // { lat, lng, label } for active radius search
  userLocation: null, // { lat, lng, label } from browser geolocation
  radiusKm: 100,
  favorites: new Set(JSON.parse(localStorage.getItem('rotty_favs') || '[]')),
  notes: JSON.parse(localStorage.getItem('rotty_notes') || '{}'),
  selectedTags: new Set(),
  visibleTagCats: new Set(JSON.parse(localStorage.getItem('rotty_visible_tag_cats') || '["health","sport","title","other"]')),
  activeTab: 'litters',
  currentContactContext: null
};

const els = {
  statBreeders: document.getElementById('stat-breeders'),
  statLitters: document.getElementById('stat-litters'),
  statSync: document.getElementById('stat-sync'),
  btnSync: document.getElementById('btn-sync'),
  inputLocation: document.getElementById('input-location'),
  selectRadius: document.getElementById('select-radius'),
  radiusValue: document.getElementById('radius-value'),
  btnGeolocate: document.getElementById('btn-geolocate'),
  radiusStatus: document.getElementById('radius-status'),
  selectTimeframe: document.getElementById('select-timeframe'),
  customDates: document.getElementById('custom-dates'),
  selectDateMode: document.getElementById('select-date-mode'),
  inputDateFrom: document.getElementById('input-date-from'),
  inputDateTo: document.getElementById('input-date-to'),
  inputSearch: document.getElementById('input-search'),
  selectCountry: document.getElementById('select-country'),
  selectState: document.getElementById('select-state'),
  chkOnlyLitters: document.getElementById('chk-only-litters'),
  chkOnlyAdrk: document.getElementById('chk-only-adrk'),
  chkOnlyFavs: document.getElementById('chk-only-favs'),
  favCount: document.getElementById('fav-count'),
  btnReset: document.getElementById('btn-reset'),
  countLitters: document.getElementById('count-litters'),
  countBreeders: document.getElementById('count-breeders'),
  littersList: document.getElementById('litters-list'),
  breedersList: document.getElementById('breeders-list'),
  dialog: document.getElementById('contact-dialog'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogLocation: document.getElementById('dialog-location'),
  dialogLitterSummary: document.getElementById('dialog-litter-summary'),
  contactLoading: document.getElementById('contact-loading'),
  contactResults: document.getElementById('contact-results'),
  inqName: document.getElementById('inq-name'),
  inqCity: document.getElementById('inq-city'),
  inqPhone: document.getElementById('inq-phone'),
  inqHousing: document.getElementById('inq-housing'),
  inqExperience: document.getElementById('inq-experience'),
  inqPreference: document.getElementById('inq-preference'),
  inqMessage: document.getElementById('inq-message'),
  btnCopyMsg: document.getElementById('btn-copy-msg'),
  btnMailto: document.getElementById('btn-mailto'),
  copyFeedback: document.getElementById('copy-feedback'),
  btnDialogFav: document.getElementById('btn-dialog-fav')
};

function getFavKey(breeder, litter) {
  return (litter && litter.id) || (breeder && breeder.id) || '';
}

function toggleFavorite(key) {
  if (!key) return;
  if (state.favorites.has(key)) state.favorites.delete(key);
  else state.favorites.add(key);
  localStorage.setItem('rotty_favs', JSON.stringify([...state.favorites]));
  render();
}

// Leaflet map setup: Dark Navi (Esri Dark Gray), Satellite (Navi), and Light OSM
const darkBase = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 16,
  attribution: '&copy; Esri, HERE, Garmin, OpenStreetMap'
});
const darkRef = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 16
});
const darkNaviGroup = L.layerGroup([darkBase, darkRef]);

const satelliteImagery = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19,
  attribution: '&copy; Esri, Maxar, Earthstar Geographics',
  className: 'sat-imagery-tile'
});
const satelliteRoads = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19
});
const satelliteLabels = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19
});
const satelliteNaviGroup = L.layerGroup([satelliteImagery, satelliteRoads, satelliteLabels]);

const osmLightLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap-Mitwirkende'
});

const mapEl = document.getElementById('map');
const map = L.map('map', {
  scrollWheelZoom: true,
  layers: [darkNaviGroup]
}).setView([51.1657, 10.4515], 6);

L.control.layers(
  {
    'Dark Navi': darkNaviGroup,
    'Satellit (Navi)': satelliteNaviGroup,
    'Karte (Hell)': osmLightLayer
  },
  null,
  { position: 'topright', collapsed: false }
).addTo(map);

map.on('baselayerchange', e => {
  mapEl.classList.toggle('map-light-mode', e.name === 'Karte (Hell)');
});

const clusterGroup = L.markerClusterGroup({
  maxClusterRadius: 42,
  spiderfyOnMaxZoom: true,
  showCoverageOnHover: false
});
map.addLayer(clusterGroup);

let radiusLayer = null;
let centerMarker = null;
const markerByBreederKey = new Map();

const GLOSSARY = [
  {
    cat: 'Gesundheit & Genetik',
    items: [
      { key: 'HD-Frei', desc: 'Hüftgelenksdysplasie: frei (bestmögliches Röntgenergebnis, A).' },
      { key: 'HD +/-', desc: 'Hüftgelenksdysplasie: Übergangsform (leicht, B) – zur Zucht zugelassen.' },
      { key: 'ED-Frei', desc: 'Ellbogendysplasie: frei (keine Anzeichen von Gelenkveränderungen).' },
      { key: 'ED +/-', desc: 'Ellbogendysplasie: Grenzfall / leichte Ausprägung.' },
      { key: 'JLPP-N/N', desc: 'Juvenile Laryngeale Paralyse & Polyneuropathie: reinerbig frei (kein Träger, Welpen können nicht erkranken).' },
      { key: 'JLPP-N/m', desc: 'JLPP-Anlageträger (gesund, darf nur mit N/N verpaart werden).' }
    ]
  },
  {
    cat: 'Prüfungen & Ausbildung',
    items: [
      { key: 'BH', desc: 'Begleithundeprüfung (Grundgehorsam & Verkehrssicherheit).' },
      { key: 'AD/IAD', desc: 'Ausdauerprüfung (20 km Lauf neben dem Fahrrad).' },
      { key: 'IPO/IGP', desc: 'Internationale Gebrauchshundeprüfung (Fährte, Unterordnung, Schutzdienst – Stufen I bis III).' },
      { key: 'FH/IFH', desc: 'Fährtenhundeprüfung (anspruchsvolle Nasenarbeit).' },
      { key: 'ZTP', desc: 'Zuchttauglichkeitsprüfung (Wesenstest, Schussfestigkeit & Formwert).' },
      { key: 'Gek.b.', desc: 'Gekört bis … (höchste Zuchtzulassung im ADRK für besondere Wesens- und Formwertqualität).' }
    ]
  },
  {
    cat: 'Zuchtklassen & Titel',
    items: [
      { key: 'ADRK', desc: 'Allgemeiner Deutscher Rottweiler-Klub e.V. (offizieller Rassezuchtverein im VDH/FCI).' },
      { key: 'EZ', desc: 'Einfachzucht (beide Eltern haben ZTP, erfüllen alle Gesundheitsvorgaben).' },
      { key: 'GZ', desc: 'Gebrauchshundzucht (mind. ein Elternteil hat eine bestandene IGP/IPO-Prüfung).' },
      { key: 'KZ', desc: 'Körzucht (Eltern sind gekört).' },
      { key: 'KLZ / Leistungszucht', desc: 'Kör- und Leistungszucht (höchste ADRK-Zuchtklasse: Körung + Leistungsprüfungen).' },
      { key: 'ZB', desc: 'Zuchtbuchnummer (eindeutige ADRK/VDH-Registrierungsnummer).' },
      { key: 'DT.(ADRK)-CH / VDH-CH', desc: 'Deutscher Champion (ADRK / VDH) auf Zuchtschauen.' },
      { key: 'KS / BS / WS', desc: 'Klubsieger (KS), Bundessieger (BS), Weltsieger (WS).' }
    ]
  }
];

const TOOLTIP_RULES = [
  [/\bHD-Frei\b/gi, 'Hüftgelenksdysplasie: frei (bestes Ergebnis)'],
  [/\bHD\s*\+\/-/gi, 'Hüftgelenksdysplasie: Übergangsform (B)'],
  [/\bED-Frei\b/gi, 'Ellbogendysplasie: frei'],
  [/\bED\s*\+\/-/gi, 'Ellbogendysplasie: Grenzfall'],
  [/\bJLPP-N\/N\b/gi, 'JLPP-Gentest: reinerbig frei (kein Träger)'],
  [/\bJLPP-N\/m\b/gi, 'JLPP-Gentest: Anlageträger (gesund)'],
  [/\bIPO\/IGP(?:\s+[I1-3]+)?\b/gi, 'Gebrauchshundeprüfung (Fährte, Unterordnung, Schutzdienst)'],
  [/\bFH\/IFH(?:\s+[I1-3]+)?\b/gi, 'Fährtenhundeprüfung'],
  [/\bAD\/IAD\b/gi, 'Ausdauerprüfung (20 km Lauf)'],
  [/\bBH\b/g, 'Begleithundeprüfung'],
  [/\bZTP\b/g, 'Zuchttauglichkeitsprüfung'],
  [/\bGek\.b\.[0-9.]*/gi, 'Gekört bis (höchste ADRK-Zuchtzulassung)'],
  [/\bLeistungszucht\b/gi, 'Kör- und Leistungszucht (höchste ADRK-Zuchtklasse)'],
  [/\bGebrauchshundzucht\b/gi, 'Zucht mit geprüften Gebrauchshunden (IGP/IPO)'],
  [/\bKörzucht\b/gi, 'Zucht aus gekörten Elterntieren'],
  [/\bEinfachzucht\b/gi, 'Basis-Zuchtklasse mit ZTP & Gesundheitsprüfung'],
  [/\bZB\b/g, 'Zuchtbuchnummer im ADRK']
];

function annotateAbbr(rawText = '') {
  let html = escapeHtml(rawText);
  for (const [regex, title] of TOOLTIP_RULES) {
    html = html.replace(regex, match => `<abbr class="abbr-tip" data-tip="${escapeHtml(title)}" aria-label="${escapeHtml(title)}" tabindex="0">${match}</abbr>`);
  }
  return html;
}

function getTagMeta(token) {
  if (/^(HD|ED)-Frei$/i.test(token) || /^JLPP-N\/N/i.test(token)) {
    const title = TOOLTIP_RULES.find(([r]) => r.test(token))?.[1] || 'Gesundheitswert: frei / unbedenklich';
    return { cat: 'health', cls: 'tag-bubble--ok', title };
  }
  if (/^(HD|ED)\s*\+\/-/i.test(token) || /^JLPP-N\/m/i.test(token)) {
    const title = TOOLTIP_RULES.find(([r]) => r.test(token))?.[1] || 'Übergangsform / Anlageträger';
    return { cat: 'health', cls: 'tag-bubble--warn', title };
  }
  if (/^(IPO\/IGP|FH\/IFH|BH|AD\/IAD|ZTP)/i.test(token)) {
    const title = TOOLTIP_RULES.find(([r]) => r.test(token))?.[1] || 'Ausbildungs- / Leistungsprüfung';
    return { cat: 'sport', cls: 'tag-bubble--sport', title };
  }
  if (/Gek\.b\.|CH\b|KS|BS|WS|WJS|KJS|LDM|VDH-ES|GW/i.test(token)) {
    const title = /Gek\.b\./i.test(token)
      ? 'Gekört bis (höchste ADRK-Zuchtzulassung)'
      : 'Schau- / Sieger- / Championtitel';
    return { cat: 'title', cls: 'tag-bubble--title', title };
  }
  if (/^ADRK/i.test(token)) {
    return { cat: 'other', cls: '', title: 'ADRK-Registrierungs- / Zuchtbuchnummer' };
  }
  return { cat: 'other', cls: '', title: '' };
}

function renderHealthBubbles(hd, ed, details = '') {
  const combined = [hd, ed, details].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  if (!combined) return '';

  // Tokenize keeping multi-word phrases like "HD +/-", "IPO/IGP III", "ADRK 142225" intact
  const regex = /(?:HD|ED)-(?:Frei|\+\/-)|(?:HD|ED)\s+\+\/-|(?:IPO\/IGP|FH\/IFH)\s+[I1-3]+|JLPP-N\/[Nm](?:\(\*\))?|AD\/IAD|ADRK\s+\d+|Gek\.b\.[0-9.]+|\S+/gi;
  const tokens = combined.match(regex) || [];

  const visibleHtml = tokens
    .map(tok => ({ tok, ...getTagMeta(tok) }))
    .filter(item => state.visibleTagCats.has(item.cat))
    .map(({ tok, cls, title }) => {
      const matchedFilter = TAG_FILTER_GROUPS.flatMap(g => g.tags).find(t => t.test(tok));
      const filterAttr = matchedFilter ? ` data-filter-tag="${matchedFilter.id}"` : '';
      const activeCls = matchedFilter && state.selectedTags.has(matchedFilter.id) ? ' tag-bubble--active' : '';
      const clickCls = matchedFilter ? ' tag-bubble--clickable' : '';
      const hintSuffix = matchedFilter
        ? (state.selectedTags.has(matchedFilter.id) ? ' · ✓ Filter aktiv (Klick = entfernen)' : ' · Klick = filtern')
        : '';
      const fullTip = title ? `${title}${hintSuffix}` : (hintSuffix ? hintSuffix.replace(/^\s*·\s*/, '') : '');
      const tipAttr = fullTip ? ` data-tip="${escapeHtml(fullTip)}" aria-label="${escapeHtml(fullTip)}" tabindex="0"` : '';
      return `<span class="tag-bubble ${cls}${clickCls}${activeCls}"${tipAttr}${filterAttr}>${escapeHtml(tok)}</span>`;
    })
    .join('');

  return visibleHtml ? `<div class="tag-bubbles">${visibleHtml}</div>` : '';
}

function renderGlossary() {
  const box = document.getElementById('glossary-box');
  if (!box) return;
  box.innerHTML = GLOSSARY.map(group => `
    <div class="glossary-group">
      <h3>${escapeHtml(group.cat)}</h3>
      <dl class="glossary-grid">
        ${group.items.map(i => `<div class="glossary-item"><dt>${escapeHtml(i.key)}</dt><dd>${escapeHtml(i.desc)}</dd></div>`).join('')}
      </dl>
    </div>
  `).join('');
}

const TAG_FILTER_GROUPS = [
  {
    cat: 'Gesundheit',
    cls: 'tag-bubble--ok',
    tags: [
      { id: 'hd-frei', label: 'HD-Frei', test: t => /\bhd-frei\b/i.test(t) },
      { id: 'ed-frei', label: 'ED-Frei', test: t => /\bed-frei\b/i.test(t) },
      { id: 'jlpp-nn', label: 'JLPP-N/N', test: t => /\bjlpp-n\/n\b/i.test(t) }
    ]
  },
  {
    cat: 'Prüfungen',
    cls: 'tag-bubble--sport',
    tags: [
      { id: 'igp', label: 'IPO / IGP', test: t => /\bipo\/igp\b/i.test(t) },
      { id: 'bh', label: 'BH', test: t => /\bbh\b/i.test(t) },
      { id: 'ad', label: 'AD / IAD', test: t => /\bad\/iad\b/i.test(t) },
      { id: 'fh', label: 'FH / IFH', test: t => /\bfh\/ifh\b/i.test(t) }
    ]
  },
  {
    cat: 'Zucht & Titel',
    cls: 'tag-bubble--title',
    tags: [
      { id: 'leistungszucht', label: 'Leistungszucht', test: t => /leistungszucht/i.test(t) },
      { id: 'gekoert', label: 'Gekört', test: t => /gek\.b\.|körzucht/i.test(t) },
      { id: 'champion', label: 'Champion / Sieger', test: t => /-ch\b|ks'|bs'|ws'|wjs'|kjs'/i.test(t) }
    ]
  }
];

function renderTagFilters() {
  const container = document.getElementById('tag-filter-groups');
  const countBadge = document.getElementById('active-tags-count');
  if (countBadge) countBadge.textContent = state.selectedTags.size;
  if (!container) return;

  container.innerHTML = TAG_FILTER_GROUPS.map(g => `
    <div class="tag-filter-group">
      <span class="tag-filter-cat">${escapeHtml(g.cat)}</span>
      ${g.tags.map(tag => `
        <button type="button" class="tag-filter-btn ${g.cls} ${state.selectedTags.has(tag.id) ? 'is-active' : ''}" data-tag-id="${tag.id}">
          ${escapeHtml(tag.label)}
        </button>
      `).join('')}
    </div>
  `).join('');

  container.querySelectorAll('.tag-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.tagId;
      if (state.selectedTags.has(id)) state.selectedTags.delete(id);
      else state.selectedTags.add(id);
      document.querySelectorAll('.js-cat-vis').forEach(chk => {
  chk.checked = state.visibleTagCats.has(chk.value);
  chk.addEventListener('change', () => {
    if (chk.checked) state.visibleTagCats.add(chk.value);
    else state.visibleTagCats.delete(chk.value);
    localStorage.setItem('rotty_visible_tag_cats', JSON.stringify([...state.visibleTagCats]));
    render();
  });
});

renderTagFilters();
      render();
    });
  });
}

function getLitterTagText(l) {
  return [
    l.zuchtklasse,
    l.sire?.hd, l.sire?.ed, l.sire?.details,
    l.dam?.hd, l.dam?.ed, l.dam?.details
  ].filter(Boolean).join(' ');
}

const ICONS = {
  mail: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
  pin: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21c-4-4-7-7.5-7-11a7 7 0 1 1 14 0c0 3.5-3 7-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  route: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>',
  ext: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="inline-size:13px;block-size:13px"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
  mating: '<svg class="tl-ico tl-ico--mating" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  birth: '<svg class="tl-ico tl-ico--birth" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  home: '<svg class="tl-ico tl-ico--home" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>'
};

function rottyFavSvg() {
  return `<svg class="rotty-fav-ico" viewBox="0 0 24 24" aria-hidden="true">
    <path class="rf-heart" d="M12 20.5s-7.5-4.7-7.5-10.2C4.5 7 7 4.5 10 4.5c1.7 0 3 .9 3.7 2 .7-1.1 2-2 3.7-2 3 0 5.5 2.5 5.5 5.8 0 5.5-7.5 10.2-7.5 10.2z" transform="translate(-1.7 0)"/>
  </svg>`;
}

function googleMapsUrl(item) {
  const dest = (item.lat != null && item.lng != null)
    ? `${item.lat},${item.lng}`
    : `${item.plz || ''} ${item.ort || ''}`.trim();
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateDE(iso) {
  if (!iso) return '–';
  const [y, m, d] = iso.split('-');
  const formatted = `${d}.${m}.${y}`;
  return iso === toIsoDate(new Date()) ? `Heute (${formatted})` : formatted;
}

function toIsoDate(d) {
  return d.toISOString().slice(0, 10);
}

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

function daysBetween(isoA, isoB) {
  const a = new Date(`${isoA}T12:00:00Z`);
  const b = new Date(`${isoB}T12:00:00Z`);
  return Math.round((b - a) / 86400000);
}

function getLitterStatus(litter) {
  const today = toIsoDate(new Date());
  if (today < litter.expectedBirth) {
    const days = daysBetween(today, litter.expectedBirth);
    const label = days === 0 ? 'Termin heute!' : days === 1 ? 'Geburt morgen' : `Geburt in ${days} Tagen`;
    return { label, cls: 'pill--expected', priority: 1 };
  }
  if (today <= litter.expectedHandover) {
    const ageDays = daysBetween(litter.expectedBirth, today);
    const weeks = Math.max(0, Math.floor(ageDays / 7));
    const daysToGo = daysBetween(today, litter.expectedHandover);
    const label = daysToGo <= 14
      ? `Abgabe in ${daysToGo} Tg.`
      : `Welpen ca. ${weeks} Wo.`;
    return { label, cls: 'pill--puppies', priority: 0 };
  }
  const fourWeeksAfter = new Date(`${litter.expectedHandover}T12:00:00Z`);
  fourWeeksAfter.setUTCDate(fourWeeksAfter.getUTCDate() + 28);
  if (today <= toIsoDate(fourWeeksAfter)) {
    return { label: 'Abgabebereit', cls: 'pill--puppies', priority: 2 };
  }
  return { label: 'Deckakt gemeldet', cls: '', priority: 3 };
}

function applyPreset(preset) {
  const now = new Date();
  const from = new Date(now);
  const to = new Date(now);

  if (preset === 'upcoming') {
    to.setMonth(to.getMonth() + 4);
  } else if (preset === '3m') {
    to.setMonth(to.getMonth() + 3);
  } else if (preset === '6m') {
    to.setMonth(to.getMonth() + 6);
  } else if (preset === 'all') {
    els.inputDateFrom.value = '';
    els.inputDateTo.value = '';
    document.querySelectorAll('.chip[data-preset]').forEach(c => c.classList.toggle('is-active', c.dataset.preset === preset));
    render();
    return;
  }

  els.inputDateFrom.value = toIsoDate(from);
  els.inputDateTo.value = toIsoDate(to);
  document.querySelectorAll('.chip[data-preset]').forEach(c => c.classList.toggle('is-active', c.dataset.preset === preset));
  render();
}

function getFilteredData() {
  const q = els.inputSearch.value.trim().toLowerCase();
  const selectedCountry = els.selectCountry.value;
  const selectedState = els.selectState.value;
  const onlyAdrk = els.chkOnlyAdrk.checked;
  const onlyFavs = els.chkOnlyFavs.checked;
  const onlyLitters = els.chkOnlyLitters.checked;
  const dateMode = els.selectDateMode.value;
  const dateFrom = els.inputDateFrom.value;
  const dateTo = els.inputDateTo.value;
  const radius = Number(els.selectRadius.value);
  const center = state.center;
  const distRef = center || state.userLocation;

  const litters = state.litters
    .map(l => {
      const dist = distRef ? haversineKm(distRef.lat, distRef.lng, l.lat, l.lng) : null;
      return { ...l, dist, statusInfo: getLitterStatus(l) };
    })
    .filter(l => {
      const targetDate =
        dateMode === 'handover' ? l.expectedHandover : dateMode === 'mating' ? l.deckdatum : l.expectedBirth;
      if (dateFrom && targetDate < dateFrom) return false;
      if (dateTo && targetDate > dateTo) return false;
      if (center && radius > 0 && (l.dist == null || l.dist > radius)) return false;
      if (selectedCountry && (l.country || 'DE') !== selectedCountry) return false;
      if (selectedState && l.bundesland !== selectedState) return false;
      if (onlyFavs && !state.favorites.has(l.id)) return false;
      if (state.selectedTags.size > 0) {
        const tagText = getLitterTagText(l);
        const allTags = TAG_FILTER_GROUPS.flatMap(g => g.tags);
        for (const tagId of state.selectedTags) {
          const def = allTags.find(t => t.id === tagId);
          if (def && !def.test(tagText)) return false;
        }
      }
      if (q) {
        const hay = `${l.breederName || ''} ${l.plz} ${l.ort} ${l.zuchtklasse} ${l.sire.name} ${l.dam.name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (center && a.dist != null && b.dist != null && Math.abs(a.dist - b.dist) > 1) {
        return a.dist - b.dist;
      }
      return a.statusInfo.priority - b.statusInfo.priority || b.deckdatum.localeCompare(a.deckdatum);
    });

  const activeBreederIds = new Set(litters.map(l => l.breederId).filter(Boolean));
  const activePlzs = new Set(litters.map(l => l.plz));

  const breeders = state.breeders
    .map(b => {
      const dist = distRef ? haversineKm(distRef.lat, distRef.lng, b.lat, b.lng) : null;
      const hasLitter = activeBreederIds.has(b.id) || activePlzs.has(b.plz);
      return { ...b, dist, hasLitter };
    })
    .filter(b => {
      if (onlyAdrk && !b.adrkMember) return false;
      if (onlyFavs && !state.favorites.has(b.id)) return false;
      if (onlyLitters && !b.hasLitter) return false;
      if (selectedCountry && (b.country || 'DE') !== selectedCountry) return false;
      if (selectedState && b.bundesland !== selectedState) return false;
      if (center && radius > 0 && (b.dist == null || b.dist > radius)) return false;
      if (q) {
        const hay = `${b.name} ${b.plz} ${b.ort} ${b.bundesland || ''} ${b.region || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (center && a.dist != null && b.dist != null) return a.dist - b.dist;
      if (a.hasLitter !== b.hasLitter) return a.hasLitter ? -1 : 1;
      return a.plz.localeCompare(b.plz);
    });

  return { litters, breeders };
}

function updateMap(breeders, litters) {
  clusterGroup.clearLayers();
  markerByBreederKey.clear();

  if (radiusLayer) {
    map.removeLayer(radiusLayer);
    radiusLayer = null;
  }
  if (centerMarker) {
    map.removeLayer(centerMarker);
    centerMarker = null;
  }

  const radius = Number(els.selectRadius.value);
  if (state.center) {
    centerMarker = L.circleMarker([state.center.lat, state.center.lng], {
      radius: 8,
      color: '#ffffff',
      weight: 2,
      fillColor: '#1d5fa7',
      fillOpacity: 1
    })
      .bindPopup(`<strong>Suchzentrum</strong><br>${escapeHtml(state.center.label)}`)
      .addTo(map);

    if (radius > 0) {
      radiusLayer = L.circle([state.center.lat, state.center.lng], {
        radius: radius * 1000,
        color: '#1d5fa7',
        weight: 1.5,
        fillColor: '#1d5fa7',
        fillOpacity: 0.06
      }).addTo(map);
    }
  }

  const littersByBreeder = new Map();
  for (const l of litters) {
    const key = l.breederId || `plz:${l.plz}`;
    if (!littersByBreeder.has(key)) littersByBreeder.set(key, []);
    littersByBreeder.get(key).push(l);
  }

  for (const b of breeders) {
    if (b.lat == null || b.lng == null) continue;
    const matchedLitters = littersByBreeder.get(b.id) || littersByBreeder.get(`plz:${b.plz}`) || [];
    const hasLitter = matchedLitters.length > 0;

    const icon = L.divIcon({
      className: `custom-pin ${hasLitter ? 'custom-pin--litter' : 'custom-pin--breeder'}`,
      iconSize: hasLitter ? [16, 16] : [12, 12],
      iconAnchor: hasLitter ? [8, 8] : [6, 6]
    });

    const marker = L.marker([b.lat, b.lng], { icon });
    const distText = b.dist != null ? ` · <strong>${Math.round(b.dist)} km</strong>` : '';
    const litterHtml = hasLitter
      ? `<div style="margin-top:6px;padding:4px 6px;background:rgba(224,138,46,0.16);border:1px solid rgba(224,138,46,0.35);border-radius:5px;font-size:12px;">
           <strong>${matchedLitters.length} Wurfplanung(en)</strong><br>
           Erwartet: ${formatDateDE(matchedLitters[0].expectedBirth)}
         </div>`
      : '';

    const popupEl = document.createElement('div');
    popupEl.innerHTML = `
      <div style="min-width:190px">
        <strong style="font-size:13px">${escapeHtml(b.name)}</strong><br>
        <span style="color:#8a94a6;font-size:12px">${escapeHtml(b.plz)} ${escapeHtml(b.ort)}${distText}</span>
        ${litterHtml}
        <div style="margin-top:7px;display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn btn--primary btn--sm js-popup-contact">Kontakt &amp; Anfrage</button>
          <a class="btn btn--sm" href="${escapeHtml(googleMapsUrl(b))}" target="_blank" rel="noopener">Route ↗</a>
        </div>
      </div>
    `;
    popupEl.querySelector('.js-popup-contact').addEventListener('click', () => {
      openContactDialog({ breeder: b, litter: matchedLitters[0] || null });
    });

    marker.bindPopup(popupEl);
    clusterGroup.addLayer(marker);
    markerByBreederKey.set(b.id, marker);
  }
}

function focusOnMap(lat, lng, breederId) {
  if (lat == null || lng == null) return;
  const isMobile = window.matchMedia('(max-width: 960px)').matches;
  if (isMobile && document.body.classList.contains('mobile-show-list')) {
    setMobileView('map');
    setTimeout(() => {
      map.setView([lat, lng], 10, { animate: true });
      const marker = breederId ? markerByBreederKey.get(breederId) : null;
      if (marker) {
        clusterGroup.zoomToShowLayer(marker, () => marker.openPopup());
      }
    }, 90);
    return;
  }
  map.setView([lat, lng], 10, { animate: true });
  const marker = breederId ? markerByBreederKey.get(breederId) : null;
  if (marker) {
    clusterGroup.zoomToShowLayer(marker, () => marker.openPopup());
  }
}

function renderLitters(litters) {
  if (litters.length === 0) {
    els.littersList.innerHTML = `
      <div class="empty-state">
        <p><strong>Keine Wurfplanungen im gewählten Zeitraum / Umkreis gefunden.</strong></p>
        <p>Tipp: Erweitere den Radius oder klicke oben auf „Alle 2026“, um alle gemeldeten ADRK-Deckakte zu sehen.</p>
      </div>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const l of litters.slice(0, 120)) {
    const card = document.createElement('article');
    card.className = 'card card--highlight';
    const breederTitle = l.breederName || `ADRK-Züchter in ${l.ort}`;
    const distBadge = l.dist != null ? `<span class="pill pill--dist">${Math.round(l.dist)} km</span>` : '';

    const favKey = l.id;
    const isFav = state.favorites.has(favKey);
    const noteVal = state.notes[favKey] || '';

    card.innerHTML = `
      <div class="card__top">
        <div>
          <h3 class="card__title">${escapeHtml(breederTitle)}</h3>
          <div class="card__meta">${escapeHtml(l.plz)} ${escapeHtml(l.ort)}${l.bundesland ? ` · ${escapeHtml(l.bundesland)}` : ''}${l.zuchtklasse ? ` · ${annotateAbbr(l.zuchtklasse)}` : ''}</div>
        </div>
        <div class="card__badges">
          <span class="pill ${l.statusInfo.cls}">${escapeHtml(l.statusInfo.label)}</span>
          ${distBadge}
          <button type="button" class="fav-btn ${isFav ? 'is-fav' : ''}" aria-label="Als Favorit speichern" title="Favorit speichern">${rottyFavSvg()}</button>
        </div>
      </div>

      <div class="timeline">
        <div class="timeline__step"><span class="tl-label">${ICONS.mating}Gedeckt am</span><strong>${formatDateDE(l.deckdatum)}</strong></div>
        <div class="timeline__step"><span class="tl-label">${ICONS.birth}Geburt ca.</span><strong>${formatDateDE(l.expectedBirth)}</strong></div>
        <div class="timeline__step"><span class="tl-label">${ICONS.home}Auszug ab</span><strong>${formatDateDE(l.expectedHandover)}</strong></div>
      </div>

      <div class="pairing">
        <div class="pairing__dog">
          <div class="pairing__role">Rüde (${annotateAbbr('ZB')} ${escapeHtml(l.sire.zbNr || '–')})</div>
          <div class="pairing__name">
            <svg role="img" class="sex-ico sex-ico--m" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="Männlich" title="Rüde (männlich)"><circle cx="10" cy="14" r="5"/><path d="M19 5l-5.4 5.4"/><path d="M15 5h4v4"/></svg>
            <span>${escapeHtml(l.sire.name)}</span>
          </div>
          ${renderHealthBubbles(l.sire.hd, l.sire.ed, l.sire.details)}
        </div>
        <div class="pairing__dog">
          <div class="pairing__role">Hündin (${annotateAbbr('ZB')} ${escapeHtml(l.dam.zbNr || '–')})</div>
          <div class="pairing__name">
            <svg role="img" class="sex-ico sex-ico--f" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="Weiblich" title="Hündin (weiblich)"><circle cx="12" cy="9" r="5"/><path d="M12 14v7"/><path d="M9 18h6"/></svg>
            <span>${escapeHtml(l.dam.name || 'Laut ADRK-Meldung')}</span>
          </div>
          ${renderHealthBubbles(l.dam.hd, l.dam.ed, l.dam.details)}
        </div>
      </div>

      ${isFav ? `<input type="text" class="fav-note-input" placeholder="Eigene Notiz (z. B. angerufen, Warteliste)…" value="${escapeHtml(noteVal)}" aria-label="Notiz zu diesem Favoriten" />` : ''}

      <div class="card__actions">
        <button type="button" class="btn btn--primary btn--sm js-contact">${ICONS.mail}<span>Kontakt</span></button>
        ${l.lat != null ? `<button type="button" class="btn btn--sm js-map">${ICONS.pin}<span>Karte</span></button>` : ''}
        <a class="btn btn--sm" href="${escapeHtml(googleMapsUrl(l))}" target="_blank" rel="noopener" title="Route in Google Maps öffnen">${ICONS.route}<span>Route</span></a>
        <div class="card__ext-links">
          <a class="action-link" href="${escapeHtml(l.adrkDeckakteUrl)}" target="_blank" rel="noopener"><span>ADRK</span>${ICONS.ext}</a>
          <a class="action-link" href="https://www.deine-tierwelt.de/kleinanzeigen/rottweiler-c79108/?q=${encodeURIComponent(l.ort)}" target="_blank" rel="noopener"><span>Tierwelt</span>${ICONS.ext}</a>
        </div>
      </div>
    `;

    card.querySelector('.fav-btn').addEventListener('click', () => toggleFavorite(favKey));
    const noteEl = card.querySelector('.fav-note-input');
    if (noteEl) {
      noteEl.addEventListener('input', e => {
        state.notes[favKey] = e.target.value;
        localStorage.setItem('rotty_notes', JSON.stringify(state.notes));
      });
    }

    card.querySelector('.js-contact').addEventListener('click', () => {
      const breeder = state.breeders.find(b => b.id === l.breederId) || {
        id: l.breederId,
        name: breederTitle,
        plz: l.plz,
        ort: l.ort,
        bundesland: l.bundesland,
        adrkUrl: l.adrkUrl,
        rottweilerDeUrl: l.rottweilerDeUrl
      };
      openContactDialog({ breeder, litter: l });
    });

    const mapBtn = card.querySelector('.js-map');
    if (mapBtn) {
      mapBtn.addEventListener('click', () => focusOnMap(l.lat, l.lng, l.breederId));
    }

    fragment.appendChild(card);
  }

  els.littersList.innerHTML = '';
  els.littersList.appendChild(fragment);
}

function renderBreeders(breeders) {
  if (breeders.length === 0) {
    els.breedersList.innerHTML = `
      <div class="empty-state">
        <p><strong>Keine Züchter für diese Filterkombination gefunden.</strong></p>
      </div>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const b of breeders.slice(0, 150)) {
    const card = document.createElement('article');
    card.className = `card ${b.hasLitter ? 'card--highlight' : ''}`;
    const isFav = state.favorites.has(b.id);
    const noteVal = state.notes[b.id] || '';
    const distBadge = b.dist != null ? `<span class="pill pill--dist">${Math.round(b.dist)} km</span>` : '';

    card.innerHTML = `
      <div class="card__top">
        <div>
          <h3 class="card__title">${escapeHtml(b.name)}</h3>
          <div class="card__meta">${escapeHtml(b.plz)} ${escapeHtml(b.ort)}${b.bundesland ? ` · ${escapeHtml(b.bundesland)}` : ''}</div>
        </div>
        <div class="card__badges">
          ${b.hasLitter ? '<span class="pill pill--expected">Wurfplanung</span>' : ''}
          ${b.adrkMember ? '<span class="pill pill--adrk">ADRK</span>' : ''}
          ${distBadge}
          <button type="button" class="fav-btn ${isFav ? 'is-fav' : ''}" aria-label="Zur Merkliste">${rottyFavSvg()}</button>
        </div>
      </div>

      ${isFav ? `<input type="text" class="fav-note-input" placeholder="Eigene Notiz (z. B. angerufen, Warteliste)…" value="${escapeHtml(noteVal)}" aria-label="Notiz zu diesem Züchter" />` : ''}

      <div class="card__actions">
        <button type="button" class="btn btn--primary btn--sm js-contact">${ICONS.mail}<span>Kontakt</span></button>
        ${b.lat != null ? `<button type="button" class="btn btn--sm js-map">${ICONS.pin}<span>Karte</span></button>` : ''}
        <a class="btn btn--sm" href="${escapeHtml(googleMapsUrl(b))}" target="_blank" rel="noopener" title="Route in Google Maps öffnen">${ICONS.route}<span>Route</span></a>
        <div class="card__ext-links">
          ${b.adrkUrl ? `<a class="action-link" href="${escapeHtml(b.adrkUrl)}" target="_blank" rel="noopener"><span>ADRK</span>${ICONS.ext}</a>` : ''}
          ${b.rottweilerDeUrl ? `<a class="action-link" href="${escapeHtml(b.rottweilerDeUrl)}" target="_blank" rel="noopener"><span>Rottweiler.de</span>${ICONS.ext}</a>` : ''}
        </div>
      </div>
    `;

    card.querySelector('.fav-btn').addEventListener('click', () => toggleFavorite(b.id));
    const noteEl = card.querySelector('.fav-note-input');
    if (noteEl) {
      noteEl.addEventListener('input', e => {
        state.notes[b.id] = e.target.value;
        localStorage.setItem('rotty_notes', JSON.stringify(state.notes));
      });
    }

    card.querySelector('.js-contact').addEventListener('click', () => {
      const litter = state.litters.find(l => l.breederId === b.id || l.plz === b.plz) || null;
      openContactDialog({ breeder: b, litter });
    });

    const mapBtn = card.querySelector('.js-map');
    if (mapBtn) {
      mapBtn.addEventListener('click', () => focusOnMap(b.lat, b.lng, b.id));
    }

    fragment.appendChild(card);
  }

  els.breedersList.innerHTML = '';
  els.breedersList.appendChild(fragment);
}

function saveSearchPrefs() {
  localStorage.setItem('rotty_search', JSON.stringify({
    location: els.inputLocation.value.trim(),
    radius: els.selectRadius.value,
    timeframe: els.selectTimeframe ? els.selectTimeframe.value : 'upcoming',
    dateFrom: els.inputDateFrom.value,
    dateTo: els.inputDateTo.value,
    country: els.selectCountry.value
  }));
}

async function restoreSearchPrefs() {
  const saved = JSON.parse(localStorage.getItem('rotty_search') || 'null');
  if (!saved) {
    applyPreset('upcoming');
    return;
  }
  if (saved.radius != null) {
    els.selectRadius.value = saved.radius;
    updateRadiusLabel();
  }
  if (saved.country) els.selectCountry.value = saved.country;
  if (saved.timeframe && els.selectTimeframe) {
    els.selectTimeframe.value = saved.timeframe;
    if (saved.timeframe === 'custom') {
      if (els.customDates) els.customDates.hidden = false;
      if (saved.dateFrom) els.inputDateFrom.value = saved.dateFrom;
      if (saved.dateTo) els.inputDateTo.value = saved.dateTo;
    } else {
      applyPreset(saved.timeframe);
    }
  } else {
    applyPreset('upcoming');
  }
  if (saved.location && saved.location !== 'Mein Standort') {
    els.inputLocation.value = saved.location;
    await runRadiusSearch();
  } else {
    render();
  }
}

function render() {
  const { litters, breeders } = getFilteredData();
  els.countLitters.textContent = litters.length;
  els.countBreeders.textContent = breeders.length;
  els.favCount.textContent = state.favorites.size;

  if (els.linkTierwelt) {
    if (state.center) {
      const r = Number(els.selectRadius.value);
      els.linkTierwelt.href = `https://www.deine-tierwelt.de/kleinanzeigen/rottweiler-c79108/?q=${encodeURIComponent(state.center.label)}${r > 0 ? `&r=${r}` : ''}`;
    } else {
      els.linkTierwelt.href = 'https://www.deine-tierwelt.de/kleinanzeigen/rottweiler-c79108/';
    }
  }

  const activeChipsEl = document.getElementById('active-tag-chips');
  if (activeChipsEl) {
    if (state.selectedTags.size === 0) {
      activeChipsEl.hidden = true;
      activeChipsEl.innerHTML = '';
    } else {
      activeChipsEl.hidden = false;
      const allTags = TAG_FILTER_GROUPS.flatMap(g => g.tags);
      activeChipsEl.innerHTML = '<span>Aktive Filter:</span>' + [...state.selectedTags].map(id => {
        const def = allTags.find(t => t.id === id);
        return `<button type="button" class="active-chip-btn" data-remove-tag="${id}">${escapeHtml(def ? def.label : id)} ✕</button>`;
      }).join('');
      activeChipsEl.querySelectorAll('.active-chip-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.selectedTags.delete(btn.dataset.removeTag);
          renderTagFilters();
          render();
        });
      });
    }
  }

  const mapBreeders = (state.selectedTags.size > 0 || state.activeTab === 'litters')
    ? breeders.filter(b => b.hasLitter)
    : breeders;

  renderLitters(litters);
  renderBreeders(breeders);
  updateMap(mapBreeders, litters);
}

// Contact Assistant Dialog
function loadInquiryProfile() {
  const saved = JSON.parse(localStorage.getItem('rotty_profile') || '{}');
  if (saved.name) els.inqName.value = saved.name;
  if (saved.city) els.inqCity.value = saved.city;
  if (saved.phone) els.inqPhone.value = saved.phone;
  if (saved.housing) els.inqHousing.value = saved.housing;
  if (saved.experience) els.inqExperience.value = saved.experience;
  if (saved.preference) els.inqPreference.value = saved.preference;
  else els.inqPreference.value = 'Rüde';
}

function saveInquiryProfile() {
  localStorage.setItem('rotty_profile', JSON.stringify({
    name: els.inqName.value,
    city: els.inqCity.value,
    phone: els.inqPhone.value,
    housing: els.inqHousing.value,
    experience: els.inqExperience.value,
    preference: els.inqPreference.value
  }));
}

function buildInquiryText() {
  const ctx = state.currentContactContext;
  if (!ctx) return;
  const { breeder, litter } = ctx;
  const name = els.inqName.value.trim() || '[Dein Name]';
  const city = els.inqCity.value.trim() || '[Dein Wohnort]';
  const phone = els.inqPhone.value.trim();
  const housing = els.inqHousing.value;
  const exp = els.inqExperience.value;
  const pref = els.inqPreference.value;

  const litterLine = litter
    ? `mit großem Interesse habe ich Ihre aktuelle Deckmeldung (${litter.sire.name} × ${litter.dam.name || 'Ihre Hündin'}, erwarteter Wurftermin ca. ${formatDateDE(litter.expectedBirth)}) gesehen.`
    : `ich bin auf der Suche nach einem gesunden, wesensfesten Rottweiler-Welpen aus kontrollierter Zucht und möchte mich gerne nach Ihrer aktuellen bzw. nächsten Wurfplanung erkundigen.`;

  els.inqMessage.value = [
    `Sehr geehrte(r) Züchter(in) des Zwingers „${breeder.name}“,`,
    '',
    litterLine,
    '',
    `Kurz zu mir: Ich komme aus ${city} (${housing}) und ${exp}. Mein Wunsch wäre ein ${pref}.`,
    '',
    `Gerne würde ich mich vorab persönlich vorstellen und erfahren, ob für die kommende Wurfplanung noch Interessenten auf der Warteliste aufgenommen werden und wann ein erstes Kennenlernen möglich wäre.`,
    '',
    `Vielen Dank im Voraus und herzliche Grüße`,
    name,
    phone ? `Tel.: ${phone}` : ''
  ].filter((line, i, arr) => !(line === '' && i === arr.length - 1)).join('\n');
}

async function openContactDialog({ breeder, litter }) {
  state.currentContactContext = { breeder, litter };
  const favKey = getFavKey(breeder, litter);
  const syncDialogFavBtn = () => {
    const active = favKey && state.favorites.has(favKey);
    els.btnDialogFav.classList.toggle('is-fav', Boolean(active));
    els.btnDialogFav.innerHTML = `${rottyFavSvg()}<span>${active ? 'Favorit' : 'Merken'}</span>`;
  };
  syncDialogFavBtn();
  els.btnDialogFav.onclick = () => {
    toggleFavorite(favKey);
    syncDialogFavBtn();
  };

  els.dialogTitle.textContent = breeder.name;
  els.dialogLocation.textContent = `${breeder.plz} ${breeder.ort}${breeder.bundesland ? ` · ${breeder.bundesland}` : ''}`;

  if (litter) {
    const sHdOk = /hd-frei/i.test(litter.sire?.hd || '');
    const dHdOk = /hd-frei/i.test(litter.dam?.hd || '');
    const sEdOk = /ed-frei/i.test(litter.sire?.ed || '');
    const dEdOk = /ed-frei/i.test(litter.dam?.ed || '');
    const jlppOk = /jlpp-n\/n/i.test(`${litter.sire?.details || ''} ${litter.dam?.details || ''}`);
    const healthBadge = (sHdOk && dHdOk && sEdOk && dEdOk && jlppOk)
      ? `<div style="margin-top:6px"><span class="pill pill--puppies">✓ Top-Gesundheitswerte (beide HD/ED-Frei &amp; JLPP-N/N)</span></div>`
      : '';

    els.dialogLitterSummary.hidden = false;
    els.dialogLitterSummary.innerHTML = `
      <strong>Wurfplanung (${escapeHtml(litter.zuchtklasse || 'ADRK')}):</strong>
      ${escapeHtml(litter.sire.name)} × ${escapeHtml(litter.dam.name || 'Hündin')}<br>
      Gedeckt: ${formatDateDE(litter.deckdatum)} · Geburt ca.: <strong>${formatDateDE(litter.expectedBirth)}</strong> · Auszug ab: ${formatDateDE(litter.expectedHandover)}
      ${healthBadge}
    `;
  } else {
    els.dialogLitterSummary.hidden = true;
  }

  els.contactLoading.hidden = false;
  els.contactResults.innerHTML = '';
  els.btnMailto.hidden = true;
  els.copyFeedback.textContent = '';

  buildInquiryText();
  els.dialog.showModal();

  // Use pre-collected contacts first (works on GitHub Pages), fallback to live local API
  let contact = breeder.contact && (breeder.contact.emails?.length || breeder.contact.phones?.length || breeder.contact.websites?.length)
    ? breeder.contact
    : { emails: [], phones: [], websites: [] };

  if (!contact.emails.length && !contact.phones.length && !contact.websites.length) {
    const params = new URLSearchParams();
    if (breeder.adrkUrl) params.set('adrkUrl', breeder.adrkUrl);
    if (breeder.rottweilerDeUrl) params.set('rwUrl', breeder.rottweilerDeUrl);
    if (params.toString()) {
      try {
        const r = await fetch(`/api/breeder-contact?${params.toString()}`);
        if (r.ok) contact = await r.json();
      } catch {
        // ignore on static hosting
      }
    }
  }

  els.contactLoading.hidden = true;
  const links = [];

  for (const email of contact.emails) {
    links.push(`<a class="btn btn--primary btn--sm" href="mailto:${escapeHtml(email)}">✉ ${escapeHtml(email)}</a>`);
  }
  for (const phone of contact.phones) {
    links.push(`<a class="btn btn--secondary btn--sm" href="tel:${escapeHtml(phone)}">📞 ${escapeHtml(phone)}</a>`);
  }
  for (const web of contact.websites) {
    let host = 'Züchter-Website';
    try { host = new URL(web).hostname.replace(/^www\./, ''); } catch {}
    links.push(`<a class="btn btn--secondary btn--sm" href="${escapeHtml(web)}" target="_blank" rel="noopener">🌐 ${escapeHtml(host)} ↗</a>`);
  }
  if (breeder.adrkUrl) {
    links.push(`<a class="btn btn--secondary btn--sm" href="${escapeHtml(breeder.adrkUrl)}" target="_blank" rel="noopener">ADRK-Eintrag ↗</a>`);
  }
  if (breeder.rottweilerDeUrl) {
    links.push(`<a class="btn btn--secondary btn--sm" href="${escapeHtml(breeder.rottweilerDeUrl)}" target="_blank" rel="noopener">Rottweiler.de Visitenkarte ↗</a>`);
  }
  const googleQ = encodeURIComponent(`Rottweiler Zwinger "${breeder.name}" ${breeder.ort}`);
  links.push(`<a class="btn btn--secondary btn--sm" href="${escapeHtml(googleMapsUrl(breeder))}" target="_blank" rel="noopener">🗺️ Google Maps Route ↗</a>`);
  links.push(`<a class="btn btn--secondary btn--sm" href="https://www.google.com/search?q=${googleQ}" target="_blank" rel="noopener">Google-Suche ↗</a>`);
  if (litter?.sire?.name) {
    links.push(`<a class="btn btn--secondary btn--sm" href="https://www.working-dog.com/search?q=${encodeURIComponent(litter.sire.name)}" target="_blank" rel="noopener">🐕 Working-Dog (Rüde) ↗</a>`);
  }
  if (litter?.dam?.name) {
    links.push(`<a class="btn btn--secondary btn--sm" href="https://www.working-dog.com/search?q=${encodeURIComponent(litter.dam.name)}" target="_blank" rel="noopener">🐕 Working-Dog (Hündin) ↗</a>`);
  }

  els.contactResults.innerHTML = links.join('');

  if (contact.emails[0]) {
    els.btnMailto.hidden = false;
    const updateMailto = () => {
      const subj = encodeURIComponent(`Welpen-Anfrage – Zwinger ${breeder.name}`);
      const body = encodeURIComponent(els.inqMessage.value);
      els.btnMailto.href = `mailto:${contact.emails[0]}?subject=${subj}&body=${body}`;
    };
    updateMailto();
    els.inqMessage.oninput = updateMailto;
  }
}

// Event Listeners
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    state.activeTab = target;
    document.querySelectorAll('.tab').forEach(t => {
      const active = t === tab;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-content').forEach(panel => {
      const active = panel.id === `panel-${target}`;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });
    render();
  });
});

// Mobile view toggle (Liste vs. Karte)
function setMobileView(view) {
  document.body.classList.toggle('mobile-show-list', view === 'list');
  document.body.classList.toggle('mobile-show-map', view === 'map');
  document.querySelectorAll('.mobile-view-btn').forEach(b => {
    b.classList.toggle('is-active', b.dataset.mobileView === view);
  });
  if (view === 'map') {
    setTimeout(() => map.invalidateSize(), 60);
  }
}

document.body.classList.add('mobile-show-list');
document.querySelectorAll('.mobile-view-btn').forEach(btn => {
  btn.addEventListener('click', () => setMobileView(btn.dataset.mobileView));
});

if (els.selectTimeframe) {
  els.selectTimeframe.addEventListener('change', () => {
    const val = els.selectTimeframe.value;
    if (val === 'custom') {
      if (els.customDates) els.customDates.hidden = false;
    } else {
      if (els.customDates) els.customDates.hidden = true;
      applyPreset(val);
    }
  });
}

function updateRadiusLabel() {
  if (!els.radiusValue) return;
  const r = Number(els.selectRadius.value);
  els.radiusValue.textContent = r > 0 ? `${r} km` : 'Alle';
}

// Auto-trigger radius search when radius slider moves or location input finishes
els.selectRadius.addEventListener('input', () => {
  updateRadiusLabel();
  if (state.center) {
    saveSearchPrefs();
    render();
  }
});
els.selectRadius.addEventListener('change', () => {
  updateRadiusLabel();
  if (els.inputLocation.value.trim()) runRadiusSearch();
  else render();
});

[els.inputDateFrom, els.inputDateTo, els.selectDateMode, els.selectCountry, els.selectState, els.chkOnlyLitters, els.chkOnlyAdrk, els.chkOnlyFavs].forEach(el => {
  el.addEventListener('change', () => {
    saveSearchPrefs();
    render();
  });
});
els.inputSearch.addEventListener('input', render);

async function runRadiusSearch() {
  const q = els.inputLocation.value.trim();
  if (!q) {
    state.center = null;
    if (els.radiusStatus) {
      els.radiusStatus.textContent = 'Kein Umkreis aktiv';
      els.radiusStatus.classList.remove('is-active');
    }
    render();
    return;
  }
  if (els.radiusStatus) els.radiusStatus.textContent = 'Suche Standort…';
  try {
    let geo = null;
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`).catch(() => null);
    if (res && res.ok) {
      geo = await res.json();
    } else if (/^\d{5}$/.test(q)) {
      const z = await fetch(`https://api.zippopotam.us/de/${q}`);
      if (z.ok) {
        const zd = await z.json();
        const p = zd.places?.[0];
        if (p) geo = { lat: Number(p.latitude), lng: Number(p.longitude), label: `${q} ${p['place name']}` };
      }
    } else {
      const n = await fetch(`https://nominatim.openstreetmap.org/search?countrycodes=de&format=json&limit=1&q=${encodeURIComponent(q)}`);
      if (n.ok) {
        const arr = await n.json();
        if (arr[0]) geo = { lat: Number(arr[0].lat), lng: Number(arr[0].lon), label: arr[0].display_name.split(',').slice(0, 2).join(', ') };
      }
    }
    if (!geo) {
      if (els.radiusStatus) {
        els.radiusStatus.textContent = 'Ort oder PLZ nicht gefunden.';
        els.radiusStatus.classList.remove('is-active');
      }
      return;
    }
    state.center = geo;
    saveSearchPrefs();
    const r = Number(els.selectRadius.value);
    if (els.radiusStatus) {
      els.radiusStatus.textContent = r > 0 ? `Aktiv: ${r} km um ${geo.label}` : `Sortiert nach Entfernung zu ${geo.label}`;
      els.radiusStatus.classList.add('is-active');
    }
    render();
    map.setView([geo.lat, geo.lng], r > 0 && r <= 50 ? 9 : 8);
  } catch {
    if (els.radiusStatus) els.radiusStatus.textContent = 'Standortsuche fehlgeschlagen.';
  }
}

let locationTimer = null;
els.inputLocation.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    runRadiusSearch();
  }
});
els.inputLocation.addEventListener('input', () => {
  clearTimeout(locationTimer);
  const v = els.inputLocation.value.trim();
  if (!v) {
    runRadiusSearch();
    return;
  }
  if (/^\d{5}$/.test(v) || v.length >= 3) {
    locationTimer = setTimeout(runRadiusSearch, 450);
  }
});

els.btnGeolocate.addEventListener('click', () => {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    pos => {
      state.center = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'Mein Standort' };
      els.inputLocation.value = 'Mein Standort';
      render();
      map.setView([state.center.lat, state.center.lng], 8);
    },
    () => {}
  );
});

els.btnReset.addEventListener('click', () => {
  state.center = null;
  els.inputLocation.value = '';
  els.selectRadius.value = '100';
  updateRadiusLabel();
  els.inputSearch.value = '';
  els.selectCountry.value = '';
  els.selectState.value = '';
  els.chkOnlyLitters.checked = false;
  els.chkOnlyAdrk.checked = false;
  els.chkOnlyFavs.checked = false;
  state.selectedTags.clear();
  document.querySelectorAll('.js-cat-vis').forEach(chk => {
  chk.checked = state.visibleTagCats.has(chk.value);
  chk.addEventListener('change', () => {
    if (chk.checked) state.visibleTagCats.add(chk.value);
    else state.visibleTagCats.delete(chk.value);
    localStorage.setItem('rotty_visible_tag_cats', JSON.stringify([...state.visibleTagCats]));
    render();
  });
});

renderTagFilters();
  if (els.selectTimeframe) els.selectTimeframe.value = 'upcoming';
  if (els.customDates) els.customDates.hidden = true;
  localStorage.removeItem('rotty_search');
  applyPreset('upcoming');
  map.setView([51.1657, 10.4515], 6);
});

els.btnSync.addEventListener('click', async () => {
  els.btnSync.disabled = true;
  els.btnSync.textContent = 'Aktualisiere…';
  try {
    const res = await fetch('/api/sync', { method: 'POST' });
    if (res.ok) {
      await loadInitialData();
    }
  } finally {
    els.btnSync.disabled = false;
    els.btnSync.innerHTML = '<span class="btn__icon" aria-hidden="true">↻</span> Daten aktualisieren';
  }
});

[els.inqName, els.inqCity, els.inqPhone, els.inqHousing, els.inqExperience, els.inqPreference].forEach(el => {
  el.addEventListener('input', () => {
    saveInquiryProfile();
    buildInquiryText();
  });
  el.addEventListener('change', () => {
    saveInquiryProfile();
    buildInquiryText();
  });
});

els.btnCopyMsg.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(els.inqMessage.value);
    els.copyFeedback.textContent = '✓ In die Zwischenablage kopiert!';
    setTimeout(() => { els.copyFeedback.textContent = ''; }, 2500);
  } catch {
    els.inqMessage.select();
    els.copyFeedback.textContent = 'Bitte mit Strg+C kopieren.';
  }
});

// Light-dismiss fallback for browsers without <dialog closedby="any">
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  els.dialog.addEventListener('pointerdown', e => { pressedOutside = outside(e, els.dialog); });
  els.dialog.addEventListener('pointerup', e => {
    if (pressedOutside && outside(e, els.dialog)) els.dialog.close();
  });
}

async function loadInitialData() {
  let data = null;
  try {
    const res = await fetch('/api/data');
    if (res.ok) data = await res.json();
  } catch {
    // fallback to static JSON files (GitHub Pages)
  }
  if (!data) {
    const [meta, breeders, litters] = await Promise.all([
      fetch('data/meta.json').then(r => r.json()).catch(() => ({})),
      fetch('data/breeders.json').then(r => r.json()).catch(() => []),
      fetch('data/litters.json').then(r => r.json()).catch(() => [])
    ]);
    data = { meta, breeders, litters };
    if (els.btnSync) els.btnSync.hidden = true;
  }
  state.breeders = data.breeders || [];
  state.litters = data.litters || [];
  state.meta = data.meta || {};

  els.statBreeders.textContent = state.breeders.length;
  els.statLitters.textContent = state.litters.length;
  if (state.meta.syncedAt) {
    const d = new Date(state.meta.syncedAt);
    const timeStr = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const isToday = d.toDateString() === new Date().toDateString();
    const dateLabel = isToday ? `heute, ${timeStr} Uhr` : `${d.toLocaleDateString('de-DE')}, ${timeStr} Uhr`;
    els.statSync.textContent = `Stand: ${dateLabel}`;
    els.statSync.title = `Letzter Datenabruf von adrk.de, rottweiler.de & SRC: ${d.toLocaleString('de-DE')} (ADRK-Deckakte: ${state.meta.deckaktePeriod || '–'})`;
  }

  // Populate Bundesländer select
  const states = [...new Set(state.breeders.map(b => b.bundesland).filter(b => b && !b.includes('/')))].sort((a, b) => a.localeCompare(b, 'de'));
  els.selectState.innerHTML = '<option value="">Alle Bundesländer</option>' +
    states.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');

  await restoreSearchPrefs();

  const contactParam = new URLSearchParams(location.search).get('contact');
  if (contactParam) {
    const litter = state.litters.find(l => l.id === contactParam || l.breederId === contactParam) || null;
    const breeder = state.breeders.find(b => b.id === contactParam || (litter && b.id === litter.breederId)) || (litter ? {
      id: litter.breederId || litter.id,
      name: litter.breederName || `ADRK-Züchter in ${litter.ort}`,
      plz: litter.plz,
      ort: litter.ort,
      bundesland: litter.bundesland,
      adrkUrl: litter.adrkUrl,
      rottweilerDeUrl: litter.rottweilerDeUrl
    } : null);
    if (breeder) openContactDialog({ breeder, litter });
  }
}

renderGlossary();
// Global fixed tooltip so scroll containers never clip tooltips
const tooltipEl = document.getElementById('floating-tooltip');
function showTooltip(target) {
  const text = target?.getAttribute('data-tip');
  if (!text || !tooltipEl) return;
  tooltipEl.textContent = text;
  tooltipEl.hidden = false;
  const r = target.getBoundingClientRect();
  const tipRect = tooltipEl.getBoundingClientRect();
  const left = Math.max(8, Math.min(r.left, window.innerWidth - tipRect.width - 8));
  const top = r.top - tipRect.height - 8 >= 8 ? r.top - tipRect.height - 8 : r.bottom + 8;
  tooltipEl.style.left = `${left}px`;
  tooltipEl.style.top = `${top}px`;
}
function hideTooltip() {
  if (tooltipEl) tooltipEl.hidden = true;
}
document.addEventListener('pointerover', e => {
  const t = e.target.closest('[data-tip]');
  if (t) showTooltip(t);
});
document.addEventListener('pointerout', e => {
  if (e.target.closest('[data-tip]')) hideTooltip();
});
document.addEventListener('focusin', e => {
  const t = e.target.closest('[data-tip]');
  if (t) showTooltip(t);
});
document.addEventListener('focusout', e => {
  if (e.target.closest('[data-tip]')) hideTooltip();
});
window.addEventListener('scroll', hideTooltip, true);

function detectUserLocationOnLoad() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    pos => {
      state.userLocation = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        label: 'Mein Standort'
      };
      render();
    },
    () => {
      // User declined or unavailable; keep PLZ / manual 📍 button ready
    },
    { enableHighAccuracy: false, timeout: 6000, maximumAge: 600000 }
  );
}

document.querySelectorAll('.js-cat-vis').forEach(chk => {
  chk.checked = state.visibleTagCats.has(chk.value);
  chk.addEventListener('change', () => {
    if (chk.checked) state.visibleTagCats.add(chk.value);
    else state.visibleTagCats.delete(chk.value);
    localStorage.setItem('rotty_visible_tag_cats', JSON.stringify([...state.visibleTagCats]));
    render();
  });
});

renderTagFilters();
document.addEventListener('pointerdown', e => {
  document.querySelectorAll('details.tag-filter-panel[open], details.more-filters[open]').forEach(det => {
    if (!det.contains(e.target)) det.open = false;
  });
});

document.addEventListener('click', e => {
  const tagEl = e.target.closest('.tag-bubble[data-filter-tag]');
  if (!tagEl) return;
  const id = tagEl.dataset.filterTag;
  if (state.selectedTags.has(id)) state.selectedTags.delete(id);
  else state.selectedTags.add(id);
  renderTagFilters();
  render();
});

loadInquiryProfile();
loadInitialData();
detectUserLocationOnLoad();
