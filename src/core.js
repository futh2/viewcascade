(function attachViewCascadeCore(globalScope) {
  'use strict';

  const DEFAULT_DEVICE = Object.freeze({
    id: 'device',
    name: 'Custom preview',
    width: 800,
    height: 600,
    zoom: 1,
  });

  const PRESETS = Object.freeze([
    Object.freeze({ id: 'iphone-17-pro', name: 'iPhone 17 Pro', width: 402, height: 874, zoom: 1 }),
    Object.freeze({ id: 'iphone-17-pro-max', name: 'iPhone 17 Pro Max', width: 440, height: 956, zoom: 1 }),
    Object.freeze({ id: 'galaxy-s24', name: 'Galaxy S24', width: 360, height: 780, zoom: 1 }),
    Object.freeze({ id: 'galaxy-s24-ultra', name: 'Galaxy S24 Ultra', width: 412, height: 915, zoom: 1 }),
    Object.freeze({ id: 'pixel-9-pro', name: 'Pixel 9 Pro', width: 393, height: 852, zoom: 1 }),
    Object.freeze({ id: 'tablet-portrait', name: 'Tablet portrait', width: 768, height: 1024, zoom: 1 }),
    Object.freeze({ id: 'ipad-pro-11', name: 'iPad Pro 11', width: 834, height: 1210, zoom: 1 }),
    Object.freeze({ id: 'tablet-landscape', name: 'Tablet landscape', width: 1280, height: 800, zoom: 1 }),
    Object.freeze({ id: 'laptop', name: 'Laptop', width: 1366, height: 768, zoom: 1 }),
    Object.freeze({ id: 'desktop', name: 'Desktop', width: 1920, height: 1080, zoom: 1 }),
  ]);

  function clampInteger(value, minimum, maximum, fallback) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return fallback;
    return Math.min(maximum, Math.max(minimum, Math.round(numeric)));
  }

  function sanitizeId(value) {
    const candidate = String(value || '').trim().toLowerCase();
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(candidate) ? candidate : 'device';
  }

  function normalizeDevice(input = {}) {
    const name = typeof input.name === 'string' && input.name.trim()
      ? input.name.trim().slice(0, 48)
      : DEFAULT_DEVICE.name;
    return {
      id: sanitizeId(input.id),
      name,
      width: clampInteger(input.width, 240, 2560, DEFAULT_DEVICE.width),
      height: clampInteger(input.height, 320, 2560, DEFAULT_DEVICE.height),
      zoom: Math.min(2, Math.max(0.25, Number.isFinite(Number(input.zoom)) ? Number(input.zoom) : 1)),
    };
  }

  function rotateDevice(input) {
    const device = normalizeDevice(input);
    return { ...device, width: device.height, height: device.width };
  }

  function parseBreakpointCondition(condition) {
    if (typeof condition !== 'string') return [];
    const values = [];
    const pattern = /(?:min-|max-)?width\s*:\s*(\d*\.?\d+)\s*(px|em|rem)|width\s*(?:>=|<=|>|<)\s*(\d*\.?\d+)\s*(px|em|rem)/gi;
    let match;
    while ((match = pattern.exec(condition)) !== null) {
      const amount = Number(match[1] || match[3]);
      const unit = (match[2] || match[4] || 'px').toLowerCase();
      if (Number.isFinite(amount)) values.push(Math.round(amount * (unit === 'px' ? 1 : 16)));
    }
    return values;
  }

  function collectUniqueBreakpoints(values) {
    return [...new Set((Array.isArray(values) ? values : [])
      .filter(Number.isFinite)
      .map(Math.round)
      .filter((value) => value >= 240 && value <= 2560))]
      .sort((left, right) => left - right);
  }

  function chooseRecordingMimeType(isTypeSupported) {
    if (typeof isTypeSupported !== 'function') return '';
    const candidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    return candidates.find((type) => isTypeSupported(type)) || '';
  }

  const RECORDING_FORMATS = Object.freeze(['raw-webm', 'muxed-webm', 'muxed-mp4']);

  function normalizeRecordingFormat(value) {
    return RECORDING_FORMATS.includes(value) ? value : 'raw-webm';
  }

  function isPreviewableUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }

  const api = Object.freeze({
    DEFAULT_DEVICE,
    PRESETS,
    clampInteger,
    normalizeDevice,
    rotateDevice,
    parseBreakpointCondition,
    collectUniqueBreakpoints,
    chooseRecordingMimeType,
    RECORDING_FORMATS,
    normalizeRecordingFormat,
    isPreviewableUrl,
  });

  globalScope.ViewCascadeCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
