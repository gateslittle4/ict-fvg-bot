// chartStyle.js - couleurs du graphique choisies par la personne (2026-12-25, Esdras : un graphique bleu-gris, bougies turquoise et rouges,
// « je pourrais modifier le fond, ajouter des dessins »). Script navigateur simple, sans export, comme riskConcentration.js : chart.html le
// charge avant son propre script et test/chartStyle.test.js l'exécute dans un contexte vm. Affichage seulement, aucune logique de trading.
const CHART_PRESETS = {
  nuit: { label: 'Nuit bleutée', bg: '#1a2029', grid: '#2c3441', up: '#3ccfbf', down: '#ef5670', line: '#29c4ec' },
  noir: { label: 'Noir', bg: '#05070a', grid: '#171d26', up: '#3ccfbf', down: '#ef5670', line: '#29c4ec' },
  blanc: { label: 'Blanc', bg: '#ffffff', grid: '#e4e8ee', up: '#0f9d8a', down: '#d93a55', line: '#0b7fb0' },
  origine: { label: "Couleurs d'origine", bg: '#0e141b', grid: '#1c2530', up: '#2fd480', down: '#ff5c5f', line: '#4c9eff' },
};
const CHART_COLOR_KEYS = ['bg', 'grid', 'up', 'down', 'line'];

function hexRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function mixHex(a, b, share) {
  const x = hexRgb(a), y = hexRgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, '0')).join('');
}
function rgbaOf(hex, alpha) { return `rgba(${hexRgb(hex).join(',')},${alpha})`; }
/** Fond foncé ou clair (luminance relative WCAG) : décide si le texte par-dessus est clair ou foncé. */
function isDarkHex(hex) {
  const [r, g, b] = hexRgb(hex).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18;
}

/** Réglages enregistrés -> réglages sûrs : toute valeur absente ou illisible reprend celle de « Nuit bleutée ». */
function normalizeChartStyle(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const k of CHART_COLOR_KEYS) out[k] = hexRgb(src[k]) ? src[k].toLowerCase() : CHART_PRESETS.nuit[k];
  out.showGrid = src.showGrid !== false;
  out.showActivity = src.showActivity !== false;
  return out;
}

/** Couleurs de l'habillage (barres, textes, bordures) déduites du fond, pour rester lisibles sur n'importe quelle couleur. */
function chartChrome(bg) {
  const dark = isDarkHex(bg);
  const ink = dark ? '#ffffff' : '#0a0e14';
  return {
    dark,
    text: mixHex(bg, ink, 0.92),
    muted: mixHex(bg, ink, dark ? 0.62 : 0.66),
    panel: mixHex(bg, ink, dark ? 0.07 : 0.04),
    panel2: mixHex(bg, ink, dark ? 0.12 : 0.08),
    border: mixHex(bg, ink, dark ? 0.18 : 0.16),
  };
}
/** Grille assortie à un fond choisi à la main (sinon une grille foncée resterait sur un fond clair, et l'inverse). */
function gridFor(bg) { return mixHex(bg, isDarkHex(bg) ? '#ffffff' : '#0a0e14', 0.1); }

/**
 * Barres du bas du graphique. L'API ne transporte aucun volume aujourd'hui : on montre alors l'amplitude (haut - bas) de chaque bougie,
 * et `real` vaut false pour que la page le DISE au lieu de l'appeler « volume ». Si un jour toutes les bougies ont un volume, il est utilisé.
 */
function activityBars(candles, style) {
  const real = candles.length > 0 && candles.every((c) => Number.isFinite(c.volume) && c.volume >= 0) && candles.some((c) => c.volume > 0);
  const bars = candles.map((c) => ({
    time: Math.floor(c.time / 1000),
    value: real ? c.volume : Math.max(0, c.high - c.low),
    color: rgbaOf(c.close >= c.open ? style.up : style.down, 0.34),
  }));
  return { real, bars };
}

/**
 * Coordonnée x d'une position entre deux bougies. Lightweight Charts ne place que des indices entiers : logicalToCoordinate(12.75) rend 0, et
 * un dessin fait en M15 (05:45) partait donc au bord gauche dès qu'on passait en H1. On interpole entre les deux bougies voisines.
 */
function coordinateBetweenBars(logical, toCoordinate) {
  const i = Math.floor(logical);
  const a = toCoordinate(i);
  if (logical === i || a === null) return a;
  const b = toCoordinate(i + 1);
  return b === null ? null : a + (logical - i) * (b - a);
}
