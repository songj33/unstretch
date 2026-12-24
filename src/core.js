/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* The model: a leg-stretch filter moves rows and nothing else. Rows above y0 are untouched, rows in
   [y0, y1) were pulled apart by k. This file maps rows both ways and turns one measured shape, or a
   body, into k. The rulers that work by themselves are in trace.js, repeat.js and lines.js. */
(function (root) {
  "use strict";
  var AF = {};

  /* ---------- the mapping ---------- */
  /* The filter is a remap of rows. Rows above y0 are untouched. From y0 the local stretch factor
     rises linearly from 1 to k over `ramp` rows (ramp = 0: it jumps straight to k), stays at k
     down to y1, and is 1 again below y1.  p = {y0, y1, k, ramp}.
     When the factor follows no such simple shape, p.curve = [[row, factor], ...] says how it runs,
     straight between these rows; the first is y0, the last y1, k is the largest factor and ramp the
     way to it. */
  function rampOf(p) { return Math.max(0, Math.min(p.ramp || 0, p.y1 - p.y0)); }
  /* original rows that lie in n stretched rows while the factor runs from s to t */
  function piece(n, s, t) { return Math.abs(t - s) < 1e-7 ? n / s : n * Math.log(t / s) / (t - s); }
  /* a curve with the original row of every knot, worked out once */
  var known = new WeakMap();
  function knots(p) {
    var c = p.curve, o = known.get(c); if (o) return o;
    o = { y: [], s: [], u: [] };
    for (var i = 0; i < c.length; i++) { o.y.push(c[i][0]); o.s.push(c[i][1]); o.u.push(i ? o.u[i - 1] + piece(c[i][0] - c[i - 1][0], c[i - 1][1], c[i][1]) : c[0][0]); }
    known.set(c, o); return o;
  }
  /* index of the knot that ends the piece holding v */
  function find(a, v) { var lo = 1, hi = a.length - 1; while (lo < hi) { var m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; }
  /* local stretch factor at stretched row y */
  AF.scaleAt = function (y, p) {
    if (y < p.y0 || y >= p.y1) return 1;
    if (p.curve) { var c = knots(p), i = find(c.y, y); return c.s[i - 1] + (c.s[i] - c.s[i - 1]) * Math.min(1, Math.max(0, (y - c.y[i - 1]) / (c.y[i] - c.y[i - 1]))); }
    var r = rampOf(p);
    return r > 0 && y < p.y0 + r ? 1 + (p.k - 1) * (y - p.y0) / r : p.k;
  };
  /* stretched y -> original y  (the integral of 1 / scale) */
  AF.unmapY = function (y, p) {
    if (y <= p.y0) return y;
    if (p.curve) { var c = knots(p), v = Math.min(y, p.y1), i = find(c.y, v); return c.u[i - 1] + piece(v - c.y[i - 1], c.s[i - 1], AF.scaleAt(Math.min(v, p.y1 - 1e-6), p)) + (y - v); }
    var r = rampOf(p), k = p.k, t = Math.min(y, p.y1) - p.y0, out = p.y0;
    if (r > 0) {
      var tr = Math.min(t, r), a = (k - 1) / r;
      out += Math.abs(k - 1) < 1e-9 ? tr : Math.log(1 + a * tr) / a; t -= tr;
    }
    out += t / k;
    return y > p.y1 ? out + (y - p.y1) : out;
  };
  /* original y -> stretched y  (inverse of unmapY) */
  AF.mapY = function (yt, p) {
    if (yt <= p.y0) return yt;
    if (p.curve) {
      var c = knots(p), n = c.y.length - 1; if (yt >= c.u[n]) return c.y[n] + (yt - c.u[n]);
      var i = find(c.u, yt), d = yt - c.u[i - 1], s = c.s[i - 1], g = (c.s[i] - s) / (c.y[i] - c.y[i - 1]); return c.y[i - 1] + (Math.abs(g) < 1e-9 ? d * s : s * (Math.exp(g * d) - 1) / g);
    }
    var r = rampOf(p), k = p.k, t = yt - p.y0, y = p.y0;
    if (r > 0) {
      var a = (k - 1) / r, R = Math.abs(k - 1) < 1e-9 ? r : Math.log(k) / a;      // true height of the ramp
      if (t <= R) return Math.min(p.y1, y + (Math.abs(k - 1) < 1e-9 ? t : (Math.exp(a * t) - 1) / a));
      y += r; t -= R;
    }
    var rest = (p.y1 - y) / k;                                                      // true height of the plateau
    return t <= rest ? y + t * k : p.y1 + (t - rest);
  };
  AF.restoredHeight = function (h, p) { return AF.unmapY(h, p); };
  /* The same shape with another largest factor; with another start; for the picture drawn z times as large. */
  function copy(p, o) { var q = {}, n; for (n in p) q[n] = p[n]; for (n in o) q[n] = o[n]; return q; }
  AF.withK = function (p, k) { return copy(p, { k: k, curve: p.curve && Math.abs(p.k - 1) > 1e-6 ? p.curve.map(function (c) { return [c[0], 1 + (c[1] - 1) * (k - 1) / (p.k - 1)]; }) : undefined }); };
  AF.startAt = function (p, y0) { if (!p.curve) return copy(p, { y0: y0 }); var f = (p.y1 - y0) / (p.y1 - p.y0); return copy(p, { y0: y0, ramp: p.ramp * f, curve: p.curve.map(function (c) { return [p.y1 - (p.y1 - c[0]) * f, c[1]]; }) }); };
  AF.zoom = function (p, z) { return copy(p, { y0: p.y0 * z, y1: p.y1 * z, ramp: (p.ramp || 0) * z, curve: p.curve && p.curve.map(function (c) { return [c[0] * z, c[1]]; }) }); };
  /* How far do two ways back put the same row apart, at most? */
  AF.apart = function (a, b, h) { var m = 0; for (var i = 1; i <= 64; i++) m = Math.max(m, Math.abs(AF.unmapY(i * h / 64, a) - AF.unmapY(i * h / 64, b))); return m; };

  /* ---------- shapes of known height and width ---------- */
  /* How much of a shape's height lies in the stretched band → k from its h/w.
     trueRatio = real height / real width (1 for a square or a sphere). */
  AF.kFromBox = function (box, p, trueRatio) {
    var top = box.y, bot = box.y + box.h, tr = trueRatio || 1, kx = p.kx || 1;
    var inBand = Math.max(0, Math.min(bot, p.y1) - Math.max(top, p.y0)), outBand = box.h - inBand;
    if (inBand < 0.15 * box.h) return { k: null, frac: inBand / box.h };
    // true width = box.w / kx ; true height (stretch undone with factor k) = true width * tr
    var want = (box.w / kx) * tr;
    if (want - outBand <= 0) return { k: null, frac: inBand / box.h };
    if (!rampOf(p) && !p.curve) return { k: inBand / (want - outBand), frac: inBand / box.h };
    function trueH(k) { var q = AF.withK(p, k); return AF.unmapY(bot, q) - AF.unmapY(top, q); }
    var lo = 0.3, hi = 6;                                   // trueH falls as k grows
    if (trueH(lo) < want || trueH(hi) > want) return { k: null, frac: inBand / box.h };
    for (var i = 0; i < 60; i++) { var m = 0.5 * (lo + hi); if (trueH(m) > want) lo = m; else hi = m; }
    return { k: 0.5 * (lo + hi), frac: inBand / box.h };
  };
  /* Whole-frame horizontal squeeze. kx = width now / true width (0.9 = squeezed to 90%).
     Nothing inside the frame escaped it, so only an object of known shape can measure it:
     kx = (width now * trueRatio) / true height, the height taken with the vertical stretch undone. */
  AF.kxFromBox = function (box, p, trueRatio) {
    var top = box.y, bot = box.y + box.h, tr = trueRatio || 1;
    var inBand = Math.max(0, Math.min(bot, p.y1) - Math.max(top, p.y0));
    var q = p.k ? p : AF.withK(p, 1), trueH = AF.unmapY(bot, q) - AF.unmapY(top, q);
    if (trueH <= 0) return { kx: null, frac: inBand / box.h };
    return { kx: (box.w * tr) / trueH, frac: inBand / box.h };
  };

  /* ---------- body proportions, for reference only ---------- */
  /* Knee (mid-patella) height / stature and crotch height / stature, computed from
     ANSUR II (2012 US Army survey, 4,082 men + 1,986 women, public data). */
  AF.PRIORS = {
    knee:   { label: "膝盖高 / 身高", p05: 0.263, p50: 0.277, p95: 0.293 },
    crotch: { label: "裆高 / 身高",   p05: 0.458, p50: 0.481, p95: 0.505 }
  };
  /* pts: stretched-image y of head top (H), joint (J = knee or crotch), sole (S). */
  AF.kFromBody = function (H, J, S, p, r) {
    function ratio(k) {
      var q = AF.withK(p, k);
      var h = AF.unmapY(H, q), j = AF.unmapY(J, q), s = AF.unmapY(S, q);
      return (s - j) / (s - h);
    }
    var lo = 0.4, hi = 4, flo = ratio(lo) - r, fhi = ratio(hi) - r;
    if (!(S > J && J > H) || flo * fhi > 0) return null;
    for (var i = 0; i < 60; i++) {
      var mid = 0.5 * (lo + hi), fm = ratio(mid) - r;
      if (fm * flo > 0) { lo = mid; flo = fm; } else hi = mid;
    }
    return 0.5 * (lo + hi);
  };
  AF.bodyEstimate = function (H, J, S, p, which) {
    var pr = AF.PRIORS[which];
    return { k50: AF.kFromBody(H, J, S, p, pr.p50), kA: AF.kFromBody(H, J, S, p, pr.p05), kB: AF.kFromBody(H, J, S, p, pr.p95),
             observed: (S - J) / (S - H) };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = AF;
  root.AF = AF;
})(typeof globalThis !== "undefined" ? globalThis : this);
