const test = require('node:test');
const assert = require('node:assert/strict');

const {
  clampInteger,
  normalizeDevice,
  rotateDevice,
  parseBreakpointCondition,
  collectUniqueBreakpoints,
  chooseRecordingMimeType,
  normalizeRecordingFormat,
  isPreviewableUrl,
  PRESETS,
} = require('../src/core.js');

test('default overview contains ten distinct responsive presets', () => {
  assert.equal(PRESETS.length, 10);
  assert.equal(new Set(PRESETS.map((preset) => preset.id)).size, 10);
  assert.deepEqual(PRESETS.slice(0, 4).map((preset) => preset.name), [
    'iPhone 17 Pro', 'iPhone 17 Pro Max', 'Galaxy S24', 'Galaxy S24 Ultra',
  ]);
  assert.equal(PRESETS.some((preset) => preset.width > preset.height), true);
});

test('clampInteger accepts numeric input and enforces bounds', () => {
  assert.equal(clampInteger('390', 240, 2560, 800), 390);
  assert.equal(clampInteger(90, 240, 2560, 800), 240);
  assert.equal(clampInteger(9999, 240, 2560, 800), 2560);
  assert.equal(clampInteger('bad', 240, 2560, 800), 800);
});

test('normalizeDevice produces a safe immutable-shaped device', () => {
  assert.deepEqual(normalizeDevice({ id: '<x>', name: '', width: 390.4, height: 844.8, zoom: 4 }), {
    id: 'device',
    name: 'Custom preview',
    width: 390,
    height: 845,
    zoom: 2,
  });
});

test('rotateDevice swaps dimensions without mutating the input', () => {
  const original = { id: 'phone', name: 'Phone', width: 390, height: 844, zoom: 1 };
  assert.deepEqual(rotateDevice(original), { ...original, width: 844, height: 390 });
  assert.equal(original.width, 390);
});

test('parseBreakpointCondition reads px and relative width breakpoints', () => {
  assert.deepEqual(parseBreakpointCondition('(min-width: 48rem) and (max-width: 1024px)'), [768, 1024]);
  assert.deepEqual(parseBreakpointCondition('(width >= 30em)'), [480]);
  assert.deepEqual(parseBreakpointCondition('(prefers-color-scheme: dark)'), []);
});

test('collectUniqueBreakpoints sorts, deduplicates, and bounds values', () => {
  assert.deepEqual(collectUniqueBreakpoints([768, 320, 768.2, 100, 3000, 1024]), [320, 768, 1024]);
});

test('chooseRecordingMimeType prefers supported open formats', () => {
  const supports = (type) => type === 'video/webm;codecs=vp8,opus';
  assert.equal(chooseRecordingMimeType(supports), 'video/webm;codecs=vp8,opus');
  assert.equal(chooseRecordingMimeType(() => false), '');
});

test('normalizeRecordingFormat allows only the three packaged recording paths', () => {
  assert.equal(normalizeRecordingFormat('raw-webm'), 'raw-webm');
  assert.equal(normalizeRecordingFormat('muxed-webm'), 'muxed-webm');
  assert.equal(normalizeRecordingFormat('muxed-mp4'), 'muxed-mp4');
  assert.equal(normalizeRecordingFormat('../vendor.js'), 'raw-webm');
});

test('isPreviewableUrl allows only http and https', () => {
  assert.equal(isPreviewableUrl('https://example.test/page'), true);
  assert.equal(isPreviewableUrl('http://127.0.0.1:8080'), true);
  assert.equal(isPreviewableUrl('chrome://settings'), false);
  assert.equal(isPreviewableUrl('javascript:alert(1)'), false);
  assert.equal(isPreviewableUrl('not a url'), false);
});
