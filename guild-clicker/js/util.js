// Guild Clicker — shared utilities
window.GC = window.GC || {};
(function (GC) {
  'use strict';

  GC.debug = { traceUI: false, traceNet: false, traceSim: false };

  // Mirrors the Unity convention: every log goes through one place with a filterable tag.
  GC.log = function (area, ...args) {
    const key = 'trace' + area;
    if (GC.debug[key]) console.log('[GC:' + area + ']', ...args);
  };

  const U = {};

  U.rand = Math.random;
  U.randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  U.randRange = (a, b) => a + Math.random() * (b - a);
  U.chance = (p) => Math.random() < p;
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.lerp = (a, b, t) => a + (b - a) * t;

  // weighted pick: items = [{w:number, ...}] or (items, weightFn)
  U.weighted = function (items, wf) {
    wf = wf || ((x) => x.w);
    let total = 0;
    for (const it of items) total += Math.max(0, wf(it));
    if (total <= 0) return items[0];
    let r = Math.random() * total;
    for (const it of items) {
      r -= Math.max(0, wf(it));
      if (r <= 0) return it;
    }
    return items[items.length - 1];
  };

  U.shuffle = function (arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // 7 letters A–Z, collision checked against a Set or function
  U.heroId = function (exists) {
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let tries = 0; tries < 1000; tries++) {
      let s = '';
      for (let i = 0; i < 7; i++) s += L[Math.floor(Math.random() * 26)];
      if (!exists(s)) return s;
    }
    return 'Z' + Date.now().toString(36).toUpperCase().slice(-6);
  };

  U.uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  U.fmt = function (n, dec) {
    if (n === undefined || n === null || isNaN(n)) return '0';
    const neg = n < 0;
    n = Math.abs(n);
    let out;
    if (n < 1000) {
      out = dec !== undefined ? n.toFixed(dec).replace(/\.0+$/, '') : (n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString());
    } else {
      let i = 0;
      while (n >= 1000 && i < SUFFIX.length - 1) { n /= 1000; i++; }
      out = (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n).toString()) + SUFFIX[i];
    }
    return (neg ? '-' : '') + out;
  };
  U.fmtInt = (n) => Math.floor(n).toLocaleString('en-US');

  U.fmtTime = function (sec) {
    sec = Math.max(0, Math.ceil(sec));
    if (sec < 60) return sec + 's';
    const m = Math.floor(sec / 60), s = sec % 60;
    if (m < 60) return m + 'm ' + (s ? s + 's' : '');
    const h = Math.floor(m / 60), mm = m % 60;
    return h + 'h ' + (mm ? mm + 'm' : '');
  };

  U.esc = function (s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  U.deepClone = (o) => JSON.parse(JSON.stringify(o));

  // HSV (h 0-360, s 0-1, v 0-1) -> hex
  U.hsv = function (h, s, v) {
    h = ((h % 360) + 360) % 360;
    s = U.clamp(s, 0, 1); v = U.clamp(v, 0, 1);
    const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const to = (u) => Math.round((u + m) * 255).toString(16).padStart(2, '0');
    return '#' + to(r) + to(g) + to(b);
  };

  // Diminishing-returns stacking: biggest first, each extra stack worth factor^i. Never reaches zero.
  U.stackDR = function (values, factor) {
    const sorted = values.slice().sort((a, b) => Math.abs(b) - Math.abs(a));
    let t = 0;
    sorted.forEach((v, i) => { t += v * Math.pow(factor, i); });
    return t;
  };

  GC.U = U;
})(window.GC);
