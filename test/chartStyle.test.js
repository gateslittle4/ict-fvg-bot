import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// public/chartStyle.js is a plain browser script (no exports), run the way the page loads it.
const read = (f) => fs.readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(read('chartStyle.js'), ctx);
const call = (expr) => JSON.parse(vm.runInContext(`JSON.stringify(${expr})`, ctx));

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('chartStyle: nothing stored, or something unreadable, gives the default colours', () => {
  const def = call('normalizeChartStyle(null)');
  assert.equal(def.bg, call('CHART_PRESETS.nuit.bg'));
  assert.equal(def.showGrid, true);
  assert.deepEqual(call(`normalizeChartStyle({ bg: 'red;}', up: 12, showGrid: 'x' })`), def);
});

test('chartStyle: a chosen colour is kept, only the invalid ones fall back', () => {
  const s = call(`normalizeChartStyle({ bg: '#FFEEDD', down: 'javascript:1', showActivity: false })`);
  assert.equal(s.bg, '#ffeedd');
  assert.equal(s.down, call('CHART_PRESETS.nuit.down'));
  assert.equal(s.showActivity, false);
});

test('chartStyle: text stays readable on any background', () => {
  for (const bg of ['#000000', '#1a2029', '#444444', '#7a7a7a', '#888888', '#a0a0a0', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ffffff']) {
    const c = call(`chartChrome('${bg}')`);
    assert.ok(contrast(c.text, bg) >= 3.5, `${bg}: ${contrast(c.text, bg).toFixed(2)}`);
  }
});

test('chartStyle: without a volume the bars are the candle range and are not called a volume', () => {
  const r = call(`activityBars([{ time: 60000, open: 1, high: 5, low: 1, close: 4 }, { time: 120000, open: 4, high: 6, low: 3, close: 3 }], CHART_PRESETS.nuit)`);
  assert.equal(r.real, false);
  assert.deepEqual(r.bars.map((b) => [b.time, b.value]), [[60, 4], [120, 3]]);
  assert.notEqual(r.bars[0].color, r.bars[1].color);
});

test('chartStyle: a volume is used only when every candle has one', () => {
  const c = (v) => `{ time: 60000, open: 1, high: 5, low: 1, close: 4, volume: ${v} }`;
  assert.equal(call(`activityBars([${c(10)}, ${c(20)}], CHART_PRESETS.nuit)`).real, true);
  assert.equal(call(`activityBars([${c(10)}, ${c('undefined')}], CHART_PRESETS.nuit)`).real, false);
});

test('chartStyle: a drawing point between two bars is placed between them (the library answers 0 for a fraction)', () => {
  vm.runInContext('var lib = (i) => (Number.isInteger(i) ? 100 + i * 8 : 0)', ctx);
  assert.equal(call('coordinateBetweenBars(12.75, lib)'), 100 + 12.75 * 8);
  assert.equal(call('coordinateBetweenBars(-3.5, lib)'), 100 - 3.5 * 8);
  assert.equal(call('coordinateBetweenBars(12, lib)'), 196);
  assert.equal(call('coordinateBetweenBars(12.5, () => null)'), null);
});

test('chart.html: the page script parses and every element it looks up exists in the page', () => {
  const html = read('chart.html');
  const script = html.split('<script>').pop().split('</script>')[0];
  new vm.Script(script);
  const ids = new Set([...html.matchAll(/\bid="([\w-]+)"/g)].map((m) => m[1]));
  const used = [...script.matchAll(/getElementById\('([\w-]+)'\)/g)].map((m) => m[1]);
  assert.ok(used.length > 30);
  assert.deepEqual([...new Set(used)].filter((id) => !ids.has(id)), []);
  assert.equal([...html.matchAll(/\bid="([\w-]+)"/g)].length, ids.size, 'duplicate id');
});
