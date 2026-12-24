/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* Ruler 1: the trace that enlarging leaves in the pixels themselves. No DOM.

   Enlarging rows by a factor s means every new row is a blend of two old ones, and how evenly it is
   blended repeats with the fractional part of (row / s). Blended rows are smoother, so the strength
   of the row-to-row second difference beats at 1/s cycles per row. Measured over a thousand columns
   at once, that beat is a sharp spectral line, and its frequency IS the factor:
       line at f (0 < f < 0.5)   →   s = 1 / (1 - f)
   Nothing in the scene is needed: no bricks, no person, no horizon. What kills it is what happens
   to the file afterwards (strong compression, shrinking, added grain). Prior art: resampling
   detection in image forensics (Popescu & Farid 2005; Gallagher 2005; Mahdian & Saic 2008). */
(function (root) {
  "use strict";
  const AF = root.AF || (root.AF = {});
  const T = AF.trace = {};
  const STRIPS = 16, CLIP = 8, TAU = 2 * Math.PI;

  /* ------------------------------------------------------------ statistics, gathered tile by tile */
  /* The picture must be read at its own resolution: any resize destroys the trace. Big photos are
     fed in tiles so that a 24-megapixel file never has to sit in memory as one array. */
  T.begin = function (W, H) {
    const mk = n => ({ n, A: new Float32Array(n * STRIPS), B: new Float32Array(n * STRIPS), L: new Float32Array(n * STRIPS), C: new Float32Array(n * STRIPS) });
    const sx = new Uint8Array(W); for (let x = 0; x < W; x++) sx[x] = Math.min(STRIPS - 1, Math.floor(x * STRIPS / W));
    return { W, H, sx, row: mk(H), col: mk(W) };
  };
  /* g: grey tile (Uint8Array), full width, picture rows ya .. ya+h-1. Its first and last row are
     only neighbours, so consecutive tiles overlap by two rows. */
  T.tile = function (acc, g, ya, h) {
    const W = acc.W, H = acc.H, sx = acc.sx, R = acc.row, C = acc.col, RA = R.A, RB = R.B, RL = R.L, RC = R.C, CA = C.A, CB = C.B, CL = C.L, CC = C.C;
    for (let y = 1; y < h - 1; y++) {
      const Y = ya + y, r0 = Y * STRIPS, sy = Math.min(STRIPS - 1, Math.floor(Y * STRIPS / H));
      for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
        const v = g[i], c = 2 * v; let d = c - g[i - W] - g[i + W], j = r0 + sx[x]; if (d < 0) d = -d;
        RA[j] += d < CLIP ? d : CLIP; if (d <= 1) RB[j]++; RL[j] += v; RC[j]++;
        d = c - g[i - 1] - g[i + 1]; if (d < 0) d = -d; j = x * STRIPS + sy;
        CA[j] += d < CLIP ? d : CLIP; if (d <= 1) CB[j]++; CL[j] += v; CC[j]++;
      }
    }
  };

  /* ------------------------------------------------------------ one clean series per direction */
  /* High-pass, remove whatever repeats every 16 rows (the block grid of the file as it is now),
     and clip outliers. Returns the series and its local standard deviation. The grid is averaged over
     the rows around. An enlarged band whose beat lies close to the grid would print its own beat onto
     the rows above that way, so there it is averaged over the whole picture (split = -1) or on each
     side of a known start (split = row). */
  function clean(v, n, split, big) {
    const z = new Float32Array(n), c = new Float64Array(n + 1), r = 12, P = 16, m = Math.floor(n / P), half = 16, s = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i + 1] = c[i] + v[i];
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - r), b = Math.min(n, i + r + 1); z[i] = v[i] - (c[b] - c[a]) / (b - a); }
    const cum = new Float64Array((m + 1) * P), sb = split > 0 ? Math.round(split / P) : 0;
    for (let k = 0; k < m; k++) for (let p = 0; p < P; p++) cum[(k + 1) * P + p] = cum[k * P + p] + z[k * P + p];
    for (let i = 0; i < n; i++) {
      const k = Math.min(m - 1, Math.floor(i / P)), p = i % P; let a = Math.max(0, k - half), b = Math.min(m, k + half + 1);
      if (split === -1) { a = 0; b = m; } else if (sb) { if (k < sb) { b = Math.min(b, sb); a = Math.max(0, Math.min(a, b - 2 * half)); } else { a = Math.max(a, sb); b = Math.min(m, Math.max(b, a + 2 * half)); } }
      z[i] -= (cum[b * P + p] - cum[a * P + p]) / (b - a);
    }
    if (big) ungrid(z, n, big, 8, split);
    for (let i = 0; i < n; i++) c[i + 1] = c[i] + z[i] * z[i];
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 96), b = Math.min(n, i + 97); s[i] = Math.sqrt((c[b] - c[a]) / (b - a)); }
    for (let i = 0; i < n; i++) { const l = 3 * s[i]; if (z[i] > l) z[i] = l; else if (z[i] < -l) z[i] = -l; }
    return { z, s };
  }
  /* The same for the 64-row blocks of HEVC, VP9 and AV1, which only films need. */
  function ungrid(z, n, P, half, split) {
    const m = Math.floor(n / P), sb = split > 0 ? Math.min(m - 3, Math.max(3, Math.round(split / P))) : 0; if (m < 6) return; const cum = new Float64Array((m + 1) * P);
    for (let k = 0; k < m; k++) for (let p = 0; p < P; p++) cum[(k + 1) * P + p] = cum[k * P + p] + z[k * P + p];
    for (let i = 0; i < n; i++) { const k = Math.min(m - 1, Math.floor(i / P)), p = i % P; let a = Math.max(0, k - half), b = Math.min(m, k + half + 1); if (split === -1) { a = 0; b = m; } else if (sb) { if (k < sb) b = Math.min(b, sb); else a = Math.max(a, sb); } z[i] -= (cum[b * P + p] - cum[a * P + p]) / (b - a); }
  }
  function unit(z) { let s = 0; for (const v of z) s += v * v; s = Math.sqrt(s / Math.max(1, z.length)) || 1; for (let i = 0; i < z.length; i++) z[i] /= s; }
  /* Two statistics that move in opposite directions (mean second difference, share of near-zero
     ones) are combined; quiet strips count more. use(j) limits which strips take part. */
  T.series = function (st, use, split) {
    const n = st.n, zA = new Float32Array(n), zB = new Float32Array(n), strips = [], lum = [], sd = [], v = new Float32Array(n), u = new Float32Array(n), l = new Float32Array(n);
    for (let j = 0; j < STRIPS; j++) {
      if (use && !use(j)) { strips.push(null); lum.push(null); sd.push(null); continue; }
      for (let i = 0; i < n; i++) { const q = i * STRIPS + j, c = st.C[q] || 1; v[i] = Math.log(st.A[q] / c + 0.02); u[i] = st.B[q] / c; l[i] = st.L[q] / c; }
      for (const a of [v, u, l]) { a[0] = a[1]; a[n - 1] = a[n - 2]; }
      const a = clean(v, n, split, st.big), b = clean(u, n, split, st.big), zs = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const sa = a.s[i], sb = b.s[i], ia = sa > 1e-3 ? 1 / (sa + 0.004) : 0, ib = sb > 5e-4 ? 1 / (sb + 0.002) : 0;
        zA[i] += a.z[i] * ia * ia * sa; zB[i] += b.z[i] * ib * ib * sb;
        zs[i] = (ia ? a.z[i] / sa : 0) - (ib ? b.z[i] / sb : 0);
      }
      strips.push(zs); lum.push(clean(l, n, 0, st.big).z); sd.push(a.s);
    }
    unit(zA); unit(zB);
    const z = new Float32Array(n), q = new Float64Array(n + 1); for (let i = 0; i < n; i++) { z[i] = zA[i] - zB[i]; q[i + 1] = q[i] + z[i] * z[i]; }
    const out = new Float32Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 160), b = Math.min(n, i + 161), sd = Math.sqrt((q[b] - q[a]) / (b - a)); out[i] = sd > 1e-6 ? z[i] / sd : 0; }
    // the same without taking the block grid out: only used to look for the camera's own two-pixel pattern
    for (let i = 0; i < n; i++) { let a = 0, c = 0; for (let j = 0; j < STRIPS; j++) if (!use || use(j)) { a += st.A[i * STRIPS + j]; c += st.C[i * STRIPS + j]; } v[i] = Math.log(a / (c || 1) + 0.02); } v[0] = v[1]; v[n - 1] = v[n - 2];
    const plain = new Float32Array(n), pc = new Float64Array(n + 1); for (let i = 0; i < n; i++) pc[i + 1] = pc[i] + v[i]; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 12), b = Math.min(n, i + 13); plain[i] = v[i] - (pc[b] - pc[a]) / (b - a); }
    out.big = plain.big = st.big; return { z: out, plain, strips, lum, sd, n };
  };

  /* ------------------------------------------------------------ spectra */
  const plans = {};
  function fft(n) {
    if (plans[n]) return plans[n];
    const bits = Math.round(Math.log2(n)), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(TAU * i / n); sin[i] = Math.sin(TAU * i / n); }
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r >>> 0; }
    return plans[n] = function (re, im) {
      for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (let size = 2; size <= n; size <<= 1) {
        const half = size >> 1, step = n / size;
        for (let i = 0; i < n; i += size) for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half, tr = re[l] * cos[k] + im[l] * sin[k], ti = im[l] * cos[k] - re[l] * sin[k];
          re[l] = re[j] - tr; im[l] = im[j] - ti; re[j] += tr; im[j] += ti;
        }
      }
    };
  }
  T.fft = fft;
  function median(a) { a = Float64Array.from(a).sort(); return a.length ? a[a.length >> 1] : 0; }
  /* Power spectrum of z[a..b), scaled so that plain noise has mean 1 at every frequency. */
  function spectrum(z, a, b) {
    const n = b - a; let nf = 256; while (nf < 3 * n) nf <<= 1;
    const re = new Float64Array(nf), im = new Float64Array(nf); for (let i = 0; i < n; i++) re[i] = z[a + i] * (0.5 - 0.5 * Math.cos(TAU * (i + 0.5) / n));
    fft(nf)(re, im); const M = nf >> 1, P = new Float32Array(M + 1); for (let i = 0; i <= M; i++) P[i] = re[i] * re[i] + im[i] * im[i];
    const u = nf / n, hw = Math.round(Math.max(24 * u, 0.012 * nf)), step = Math.max(1, hw >> 2), v = [];
    for (let i = 0; i <= M + step; i += step) { const s = []; for (let q = Math.max(2, i - hw); q < Math.min(M, i + hw); q += Math.max(1, u >> 1)) s.push(P[q]); v.push(median(s) / Math.LN2 + 1e-12); }
    for (let i = 0; i <= M; i++) { const k = Math.floor(i / step), f = i / step - k; P[i] /= v[k] * (1 - f) + v[k + 1] * f; }
    const noise = f => { const x = fold(f) * nf / step, k = Math.min(v.length - 2, Math.floor(x)); return (v[k] + (v[k + 1] - v[k]) * (x - k)) / (0.375 * n); };
    return { P, nf, n, M, noise, big: z.big };
  }
  /* The same series with its noise made even across frequencies (phases untouched) and along the
     rows. Short stretches of rows can then be compared without strong slow changes leaking in. */
  function whiten(z, S) {
    const n = z.length; let nf = 256; while (nf < n + 200) nf <<= 1; const re = new Float64Array(nf), im = new Float64Array(nf), F = fft(nf); re.set(z); F(re, im);
    for (let i = 0; i <= nf >> 1; i++) { const f = i / nf, g = f < 0.02 ? 0 : 1 / Math.sqrt(Math.max(1e-4, S.noise(f))); re[i] *= g; im[i] *= -g; if (i && i < nf >> 1) { re[nf - i] *= g; im[nf - i] *= -g; } }
    F(re, im); const w = new Float32Array(n), c = new Float64Array(n + 1), sd = i => { const a = Math.max(0, i - 64), b = Math.min(n, i + 65); return Math.sqrt((c[b] - c[a]) / (b - a)) || 1; };
    for (let i = 0; i < n; i++) { w[i] = re[i] / nf; c[i + 1] = c[i] + w[i] * w[i]; } const o = new Float32Array(n);
    for (let i = 0; i < n; i++) { const l = 3 * sd(i); o[i] = Math.max(-l, Math.min(l, w[i])); } for (let i = 0; i < n; i++) c[i + 1] = c[i] + o[i] * o[i]; for (let i = 0; i < n; i++) w[i] = o[i] / sd(i); w.big = z.big; return w;
  }
  const fold = f => Math.abs(f - Math.round(f));
  function at(S, f, w) { f = fold(f) * S.nf; const r = (w || 0.5) * S.nf / S.n, b = Math.min(S.M, Math.ceil(f + r)); let m = 0; for (let i = Math.max(0, Math.floor(f - r)); i <= b; i++) if (S.P[i] > m) m = S.P[i]; return m; }
  /* Close to a harmonic of the present file's 8- or 16-pixel block grid? Slow changes in the grid's
     strength put side lines next to it, so stay a little away. */
  const off = (f, m) => Math.abs(f * m - Math.round(f * m)) / m;
  function onGrid(f, n, g, big) { f = fold(f); return off(f, 8) < (g || 2.4) / n || off(f, 16) < 1.5 / n || (big && (off(f, 32) < 1.5 / n || off(f, 64) < 0.8 / n)); }
  function peaks(S, thr, g) {
    const out = [], used = new Uint8Array(S.M + 1), idx = [];
    for (let i = Math.round(0.028 * S.nf); i < S.M; i++) if (S.P[i] > thr && S.P[i] >= S.P[i - 1] && S.P[i] >= S.P[i + 1]) idx.push(i);
    idx.sort((p, q) => S.P[q] - S.P[p]); const r = 3 * S.nf / S.n;
    for (const i of idx) {
      if (used[i]) continue; for (let q = Math.max(0, Math.floor(i - r)); q <= Math.min(S.M, i + r); q++) used[q] = 1;
      if (!onGrid(i / S.nf, S.n, g, S.big)) { const a = S.P[i - 1], b = S.P[i], c = S.P[i + 1], d = a - 2 * b + c < 0 ? 0.5 * (a - c) / (a - 2 * b + c) : 0; out.push({ f: (i + d) / S.nf, p: b }); }
      if (out.length > 24) break;
    }
    return out;
  }
  /* Amplitude of the series along a phase function, rows a..b (Hann-weighted). */
  function along(z, a, b, phase) {
    let re = 0, im = 0, e = 0; const n = b - a;
    for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(TAU * (i + 0.5) / n), v = z[a + i] * h, p = TAU * phase(a + i); re += v * Math.cos(p); im -= v * Math.sin(p); e += z[a + i] * z[a + i]; }
    return { re, im, p: e > 1e-9 ? (re * re + im * im) / (0.375 * e) : 0 };
  }

  /* ------------------------------------------------------------ is a line really resampling? */
  /* Resampling hits every column of a row in the same phase and does not change its brightness.
     Woven cloth, blinds, moiré and text sit in some columns only, or show up in the brightness. */
  function vet(R, f, a, b) {
    let sr = 0, si = 0, inc = 0, ns = 0, lum = 0; const A = [], ph = typeof f === "function" ? f : i => f * i;
    R.strips.forEach((S, j) => {
      if (!S) return; const v = along(S, a, b, ph), m = Math.sqrt(v.re * v.re + v.im * v.im) || 1, q = Math.sqrt(v.p) / m; A.push([v.re * q, v.im * q]); sr += v.re * q; si += v.im * q; inc += v.p; ns++;
      lum += Math.min(400, along(R.lum[j], a, b, ph).p);
    });
    const m = Math.hypot(sr, si) || 1; let good = 0; for (const v of A) if ((v[0] * sr + v[1] * si) / m > 1.2) good++;
    return { coherence: m * m / Math.max(1e-9, ns * inc), strips: good / Math.max(1, ns), n: ns, light: lum / Math.max(1, ns) };
  }
  T._ = { spectrum, peaks, at, vet, along, onGrid, fold, median, sideline: (...a) => sideline(...a), whiten: (z, S) => whiten(z, S), get COPY() { return COPY; }, get FILM() { return FILM; }, backing: (...a) => backing(...a) };

  /* ------------------------------------------------------------ the search */
  /* PAIR: how equal the two side lines of the grid are at least. CHANCE: one place in 30 has a line by
     accident, so a predicted line that is really there is worth 30 times the share of cases it is seen in. */
  /* How far ahead the best factor must be. Near 8/7, 8/6 and 8/5 the beat and all its copies sit right
     beside the block grid, which hides some of them, so it takes a clearer lead there. */
  const NEED = k => { const f = 8 * fold(1 / k); return Math.abs(f - Math.round(f)) < 0.048 ? 7 : 4; };
  const S_MIN = 1.045, S_MAX = 2.05, PAIR = 0.7, CHANCE = 30;
  /* The strength of the file's own block grid changes slowly down the picture. That puts side lines
     to the left and right of every multiple of 1/8 (and 1/16), and the two of a pair are about equally
     strong. A real beat that happens to lie there has a partner too, its own copy, but a much weaker
     one. The strongest line of the family decides, so that a beat is never dropped and its copy kept. */
  function sideline(S, f, p) {
    let F = f, P = p; for (let n = 1; n < 8; n++) { const g = fold(f + n / 8), v = g > 0.022 && !onGrid(g, S.n, 2, S.big) ? at(S, g, 0.7) : 0; if (v > P) { P = v; F = g; } }
    const near8 = Math.round(F * 8) / 8, near16 = Math.round(F * 16) / 16, near32 = Math.round(F * 32) / 32, m = Math.abs(F - near8) <= 0.011 ? 2 * near8 - F : Math.abs(F - near16) < 0.0035 ? 2 * near16 - F : S.big && Math.abs(F - near32) < 0.003 ? 2 * near32 - F : null; if (m == null) return false;
    return Math.sqrt(at(S, m, 0.8)) + 0.9 > (S.big ? 0.5 : PAIR) * Math.sqrt(P);
  }
  /* A smooth backdrop saved with strong compression turns into even steps that beat against the 8-row
     blocks. That gives a whole family of lines, f and f ± n/8, all about equally strong. A real beat
     is copied to the same places, but much weaker. → strength of the four best copies, against the line. */
  function copies(S, f, p) {
    const o = []; for (let n = 1; n < 8; n++) { const g = fold(f + n / 8); if (g > 0.022 && !onGrid(g, S.n, 2, S.big)) o.push(at(S, g, 0.7)); } if (o.length < 4) return 0;
    o.sort((a, b) => b - a); return Math.pow(o[0] * o[1] * o[2] * o[3], 0.25) / p;
  }
  /* Lines in windows of many lengths and positions; the strongest window is kept for each. */
  function lineList(R, n, thr) {
    const all = [];
    for (const frac of [1, 0.7, 0.5, 0.35, 0.25, 0.17]) {
      const L = Math.max(256, Math.round(n * frac)); if (L > n) continue; const hop = Math.max(64, L >> 2);
      for (let a = n - L; ; a -= hop) { const s = Math.max(0, a), S = spectrum(R.z, s, s + L); for (const l of peaks(S, thr)) if (!sideline(S, l.f, l.p) && copies(S, l.f, l.p) < 0.4) all.push({ f: l.f, p: l.p, a: s, b: s + L }); if (a <= 0) break; }
    }
    all.sort((x, y) => y.p - x.p); const out = [];
    for (const l of all) { if (!out.some(q => Math.abs(q.f - l.f) < 1.5 / Math.min(l.b - l.a, q.b - q.a))) out.push(l); if (out.length >= 24) break; }
    return out;
  }
  /* Every line the band shows is a pattern that repeats every 1/q original rows, enlarged by s: it
     sits at q/s. What can repeat, and how often that is seen, measured on camera photos stretched
     with a known factor:
       beat   q = 1       the blending itself: nearly always there, and usually the strongest
       color  q = 1/2     the camera's two-pixel colour pattern
       grid   q = n/8     the block grid of the photo before it was edited (they come together)
       fine   q = n/16    its colour blocks
       old    q = f, 1-f  a line that an earlier resize had left
     and copies of these lines at ± n/8, cut out by the block grid of the last save. */
  function families(old, color) {
    const o = []; for (const f of old.slice(0, 4)) o.push(f, 1 - f); const odd = []; for (let n = 1; n < 16; n += 2) odd.push(n / 16);
    return [{ q: [0.5], w: color }, { q: [1 / 8, 2 / 8, 3 / 8], w: 0.2, set: true }, { q: [5 / 8, 6 / 8, 7 / 8], w: 0.08, set: true }, { q: odd, w: 0.04 }, { q: o, w: 0.2 }];
  }
  /* Copies of a line at + 1/8 ... + 7/8, against the line itself: how often there is none, and how often
     it is weaker than 0.4, weaker than the line, up to 2.5 times as strong, stronger still. For lines below
     0.107, up to 0.23 and above (factors up to 1.12, up to 1.3 and beyond). Counted on 280 photos enlarged by
     a known factor with four kinds of interpolation. The higher the line, the harder the save cuts into it. */
  const COPY = [
    [[0.27, 0.7, 0.02, 0.004, 0.004], [0.53, 0.46, 0.006, 0.004, 0.004], [0.84, 0.15, 0.006, 0.004, 0.004], [0.39, 0.58, 0.03, 0.004, 0.004], [0.55, 0.42, 0.015, 0.004, 0.008], [0.39, 0.55, 0.055, 0.004, 0.004], [0.17, 0.71, 0.11, 0.006, 0.004]],
    [[0.38, 0.51, 0.085, 0.008, 0.014], [0.65, 0.32, 0.014, 0.005, 0.01], [0.66, 0.27, 0.045, 0.012, 0.01], [0.62, 0.31, 0.025, 0.012, 0.018], [0.76, 0.2, 0.013, 0.01, 0.01], [0.58, 0.4, 0.008, 0.006, 0.01], [0.19, 0.69, 0.09, 0.012, 0.01]],
    [[0.07, 0.47, 0.24, 0.085, 0.13], [0.19, 0.45, 0.11, 0.12, 0.13], [0.76, 0.15, 0.022, 0.02, 0.04], [0.55, 0.34, 0.042, 0.012, 0.045], [0.59, 0.32, 0.033, 0.025, 0.033], [0.51, 0.33, 0.065, 0.048, 0.04], [0.25, 0.51, 0.14, 0.04, 0.055]]];
  /* The same for films: how often there is no copy. Codecs smooth the edges of their blocks and move them about, so
     the beat stands nearly alone, and a copy is never more than half as strong. Counted on 90 clips. */
  const FILM = [[0.9, 0.6, 0.9, 0.75, 0.92, 0.85, 0.55], [0.95, 0.78, 0.9, 0.66, 0.95, 0.55, 0.92], [0.6, 0.6, 0.7, 0.66, 0.92, 0.55, 0.85]].map(r => r.map(c => [c, 0.985 - c, 0.006, 0.004, 0.004]));
  /* Likelihood ratio of a power reading: a line of unknown strength against plain noise. Capped,
     because in a picture full of lines about one place in fifty has one by chance. */
  const lr = P => { const c = Math.min(P, 10.7); return Math.exp(0.8 * c) / ((c + 1) * 9); };
  /* All local maxima, with their exact places: a strong line's place is known to a fraction of a bin. */
  function maxima(S) { if (S.max) return S.max; const o = [], P = S.P; for (let i = Math.max(2, Math.floor(0.02 * S.nf)); i < S.M; i++) if (P[i] > 5 && P[i] >= P[i - 1] && P[i] > P[i + 1]) { const d = P[i - 1] - 2 * P[i] + P[i + 1]; o.push({ f: (i + (d < 0 ? 0.5 * (P[i - 1] - P[i + 1]) / d : 0)) / S.nf, p: P[i] }); } return S.max = o; }
  /* How well does the factor s explain the lines? (sf: how uncertain 1/s is, in bins) */
  function judge(S, s, sf, fam, strong) {
    const hit = [], seen = [], mx = maxima(S), used = new Set();
    const look = (x, q) => {
      const f = fold(x); if (f < 0.022 || onGrid(f, S.n, 2, S.big) || seen.some(g => Math.abs(g - f) < 1.2 / S.n)) return null; seen.push(f);
      let best = null, near = false; for (const l of mx) { const d = Math.abs(l.f - f) * S.n; if (d > 4) continue; if (d < 0.25 + 1.2 / Math.sqrt(l.p) + sf * q) { if (used.has(l)) near = true; else if (!best || l.p > best.p) best = l; } else if (l.p > 12 && d < 2) near = true; }
      if (best) { if (best.p > 8) used.add(best); return best.p; } return near ? null : Math.min(5, at(S, f, 0.25));
    };
    const B = look(1 / s, 1); let e = B == null ? -1.2 : B < 8 ? Math.log((s < 1.3 ? 0.02 : 0.1) + 0.9 * lr(B)) : Math.log(0.08 + 0.92 * lr(B)) + 0.45 * Math.max(0, Math.log((B + 1) / 15)); e -= 5 * Math.max(0, s - 1.5); if (B > 6) hit.push({ q: 1, d: 0, f: fold(1 / s), p: B });
    for (const F of fam) {
      let set = 1, any = 0; for (const q of F.q) { const P = look(q / s, q); if (P == null) continue; if (F.set) { set *= Math.max(0.3, lr(P)); any++; } else e += Math.log(1 - F.w + F.w * lr(P)); if (P > 8) hit.push({ q, d: 0, f: fold(q / s), p: P }); }
      if (F.set && any) e += Math.log(1 - F.w + F.w * set);
    }
    let top = null; for (const h of hit) if (!top || h.p > top.p) top = h;
    if (B != null && top) e -= (fam.film ? 1 : 0.55) * Math.max(0, Math.log(top.p / Math.max(B, 1)) - 1);          // the beat should not be far weaker than what it carries along
    // the beat's own second harmonic: weak, a third of the beat at the very most
    if (B > 60) { const P2 = look(2 / s, 2); if (P2 != null && P2 < 0.4 * B) { const w = P2 < 0.12 * B ? 0.4 : 0.1; if (P2 > 6) e += Math.log(1 - w + w * lr(P2)); if (P2 > 8) hit.push({ q: 2, d: 0, f: fold(2 / s), p: P2 }); } }
    // in a file that was never compressed the third and fourth show up as well
    if (B > 300) for (const q of [3, 4]) { const P = look(q / s, q); if (P != null && P > 8 && P < 0.3 * B) { e += 2.2; hit.push({ q, d: 0, f: fold(q / s), p: P }); } }
    // The last save's block grid copies the strongest line to ± n/8, how strongly was measured (COPY above).
    const nu = top ? top.q / s : 0, up = nu >= Math.round(nu), exact = top ? Math.round(nu) + (up ? top.f : -top.f) : 0;
    if (top) for (let n = 1; n < 8; n++) {
      const P = look(exact + n / 8, 0); if (P == null) continue; const c = (fam.film ? FILM : COPY)[top.f < 0.107 ? 0 : top.f < 0.23 ? 1 : 2][(up ? 8 - n : n) - 1], r = P / top.p;
      if (P <= 8) { const w = (1 - c[0]) * Math.min(1, top.p / (fam.film ? 400 : 80)); e += Math.log(1 - w + w * lr(P)); continue; }
      e += Math.log(CHANCE * c[r < 0.4 ? 1 : r <= 1 ? 2 : r < 2.5 ? 3 : 4]); hit.push({ q: top.q, d: n / 8, f: fold(exact + n / 8), p: P });
    }
    if (!top) { // the beat itself can be hidden, above all at high frequencies, and only its copies stand out
      const nu = 1 / s, up = nu >= Math.round(nu), x = Math.round(nu) + (up ? 1 : -1) * fold(nu), C = []; for (let n = 1; n < 8; n++) { const P = look(x + n / 8, 0); if (P != null) C.push([n, P]); } C.sort((p, q) => q[1] - p[1]);
      if (C.length && C[0][1] > 13) { const m = up ? 8 - C[0][0] : C[0][0]; e += Math.log(CHANCE * (fam.film ? 0.1 : 1) * (m === 1 ? 0.45 : m === 2 ? 0.3 : m === 7 ? 0.1 : 0.04)); C.forEach(([n, P], i) => { if (P > 8) hit.push({ q: 1, d: n / 8, f: fold(x + n / 8), p: P }); if (i) e += P > 8 ? Math.log(CHANCE * 0.2) : Math.log(1 - 0.35 * Math.min(1, C[0][1] / 80)); }); }
    }
    const copy = l => hit.some(h => !h.d && h.p > 1.2 * l.p && [1, 2, 3, 4, 5, 6, 7].some(n => Math.abs(fold(h.f + n / 8) - l.f) < 1.2 / S.n));
    for (const l of strong) if (!hit.some(h => Math.abs(h.f - l.f) < 1.2 / S.n) && !copy(l)) e -= Math.min(4, 0.8 + 0.5 * Math.log(l.p / 13));
    return { s, e, beat: B, hit };
  }

  /* Where does it start, does it fade in, where does it end? The factor k and the patterns that
     carry it (qs) are known, and the level part tells how strong they are per row. Cut the picture
     into short segments. Under a proposed shape each segment has a predicted phase; score it by how
     much likelier its reading is if the pattern is there in that phase than if there is only noise. */
  function shape(z, k, qs, H, a0, b0) {
    const cs = qs.map(q => { const cr = new Float64Array(H + 1), ci = new Float64Array(H + 1); for (let i = 0; i < H; i++) { const p = TAU * q * i / k; cr[i + 1] = cr[i] + z[i] * Math.cos(p); ci[i + 1] = ci[i] - z[i] * Math.sin(p); } return { q, cr, ci }; });
    const pow = (c, a, b) => ((c.cr[b] - c.cr[a]) ** 2 + (c.ci[b] - c.ci[a]) ** 2) / (b - a), flat = (a, b) => { if (b - a < 48) return 0; let v = 0; for (const c of cs) v += pow(c, a, b); return v; };
    const peak = (lo, hi, d, end) => { let bv = -1, by = lo; for (let y = lo; y < hi; y += d) { const v = flat(y, end); if (v > bv) { bv = v; by = y; } } return by; };
    // the plain cut: the row from which the pattern, kept in step to the bottom, adds up best
    let cut = peak(0, H - 96, 4, H); cut = peak(Math.max(0, cut - 4), cut + 5, 1, H);
    // share of the band's own changes that is not the pattern: its noise level there
    for (const c of cs) { c.rate = pow(c, Math.max(cut, a0), b0) / Math.max(96, b0 - Math.max(cut, a0)); } const left = Math.max(0.08, 1 - 2 * cs.reduce((v, c) => v + c.rate, 0));
    const SEG = Math.round(Math.max(44, Math.min(H / 14, 160, 6 * left / Math.max(...cs.map(c => c.rate))))), m = Math.floor(H / SEG), top = H - m * SEG;
    for (const c of cs) c.e = Math.max(2, c.rate * SEG / left - 1);
    // likelihood of "the pattern is here in this phase" against "only noise", with its strength known roughly and a chance that it is hidden
    const llr = (P, e) => { let v = 0; for (const g of [1, 0.3, 0.09]) { const x = 1 + g * e; v += Math.exp(Math.min(30, P * (1 - 1 / x))) / x; } return Math.min(6, Math.log(0.12 + 0.88 * v / 3)); };
    const cum = new Float64Array(m + 1); for (let j = 0; j < m; j++) { const a = top + j * SEG; let v = 0; for (const c of cs) v += llr(pow(c, a, a + SEG) / (a + SEG / 2 < cut ? 1 : left), c.e); cum[j + 1] = cum[j] + v; }
    // the end: the last row up to which the sum keeps growing
    let e = m; { let best = -1e9; const ia = Math.max(0, Math.min(m - 1, Math.floor(((a0 + b0) / 2 - top) / SEG))); for (let i = m; i > ia; i--) if (cum[i] > best + (i === m ? 0 : 5)) { best = cum[i]; e = i; } }
    let y1 = top + e * SEG; if (y1 < H) { let bv = -1; const mid = Math.round((a0 + Math.min(b0, y1)) / 2); for (let b = Math.max(mid + 60, y1 - SEG), l = y1 + SEG; b <= Math.min(H, l); b += 4) { const v = flat(mid, b); if (v > bv) { bv = v; y1 = b; } } } if (y1 > H - 0.015 * H) y1 = H;
    if (y1 < H) cut = peak(0, y1 - 96, 2, y1);
    // sharper: learn strength and phase on the safe lower part of the band, then walk up row by row for as long as the rows go along with it
    { const a = Math.round(y1 - 0.65 * (y1 - cut)), n = y1 - a, m = cs.map(c => [2 * (c.cr[y1] - c.cr[a]) / n, -2 * (c.ci[y1] - c.ci[a]) / n]); let sum = 0, best = -1e9, at = cut;
      for (let i = y1 - 1; i >= 0; i--) { let v = 0; cs.forEach((c, j) => { const p = TAU * c.q * i / k; v += m[j][0] * Math.cos(p) + m[j][1] * Math.sin(p); }); v *= 0.6; sum += v * (z[i] - v / 2); if (sum > best) { best = sum; at = i; } } if (y1 - at >= 96) cut = at; }
    const first = y => Math.max(0, Math.ceil((y - top) / SEG - 1e-6)), tail = i => cum[e] - cum[Math.min(i, e)], step = { v: tail(first(cut)), y0: cut };
    function fadeAt(y0, R, fine) {
      if (y0 < 4 || R < 0.03 * H || y0 + R > y1 - 0.04 * H) return null; const a = (k - 1) / R; let v = 0, n = 0, on = 0; const j = Math.min(first(y0 + R), e);
      for (let b = Math.min(y0 + R, top + j * SEG); b - SEG >= y0; b -= SEG) {
        const sm = 1 + a * (b - SEG / 2 - y0); if (sm < 1.04) break; let u = 0;
        for (const c of cs) { if (fold(c.q / sm) < 0.045) continue; let re = 0, im = 0; for (let x = b - SEG; x < b; x++) { const p = TAU * c.q * (y0 + Math.log(1 + a * (x - y0)) / a); re += z[x] * Math.cos(p); im -= z[x] * Math.sin(p); } const P = (re * re + im * im) / SEG; u += fine ? Math.log(1 + P) : llr(P, c.e * 0.7); }
        v += u; n++; if (u > 0) on++;
      }
      if (fine) { const E = y0 + R; for (const c of cs) v += Math.log(1 + pow(c, E, Math.min(y1, E + SEG))); return { v: v / (n + 1), y0, R, n, on }; }
      return { v: v + tail(j), y0, R, n, on, own: v };
    }
    if (T.probe) T.probe({ fadeAt, step, tail, first, SEG, cs, cum, top, e, y1, k, cut, pow, llr, left });
    let fade = { v: -1e9 }; const tryAt = (y, R, fine) => { const f = fadeAt(Math.round(y), Math.round(R), fine); if (f && f.v > fade.v) { fade = f; return true; } return false; };
    const climb = (d, fine) => { for (; d >= 3; d = Math.floor(d / 2)) for (let g = 0; g < 6; g++) { const y = fade.y0, R = fade.R; let moved = false; for (const [p, q] of [[d, 0], [-d, 0], [0, 2 * d], [0, -2 * d], [d, -d], [-d, d], [d, -2 * d], [-d, 2 * d]]) moved = tryAt(y + p, R + q, fine) || moved; if (!moved) break; } };
    const d0 = Math.max(12, Math.round(H / 110)); for (const r of [0.05, 0.075, 0.1, 0.14, 0.19, 0.25, 0.32, 0.4]) for (let en = Math.max(r * H + 8, step.y0 - 0.1 * H); en < Math.min(y1 - 0.04 * H, step.y0 + 0.32 * H); en += d0) tryAt(en - r * H, r * H);
    if (fade.v > -1e8) climb(d0);
    // on photos with a hard start this adds up to about 1 per segment, on gradual ones to 4 and more
    const gradual = fade.v > step.v + 6 && fade.own > Math.max(6.3, 1.6 * fade.n) && fade.on >= 0.8 * fade.n, out = { y0: step.y0, ramp: 0, y1, v: step.v, step: step.v, above: cum[first(cut) > 0 ? first(cut) - 1 : 0], fade: fade.v, on: fade.on, n: fade.n, own: fade.own, seg: SEG, cut };
    if (gradual) { fade = fadeAt(fade.y0, fade.R, true); climb(Math.round(SEG / 4), true); out.y0 = fade.y0; out.ramp = fade.R; out.v = out.fade; }
    return out;
  }
  /* "No beat above the start" only means something where a beat could have survived: a clear sky or a
     plain wall is wiped smooth by the save. For every step upward, compare the detail there with the
     detail of the rows that do show the beat, and add up how much likelier the readings are without a
     beat than with one. lo: the start may also lie anywhere down from this row; -1: nothing above the
     start can tell, so the whole picture may have been enlarged. */
  function backing(st, R, k, qs, sh, z) {
    const H = R.n, a = Math.round(Math.min(sh.y0 + sh.ramp, sh.y1 - 200)), b = Math.round(sh.y1), SEG = 48, level = (j, p, q) => { let v = 0, c = 0; for (let i = p; i < q; i++) { v += st.A[i * STRIPS + j]; c += st.C[i * STRIPS + j]; } return v / Math.max(1, c); }, spread = (j, p, q) => { let v = 0, n = 0; for (let i = p; i < q; i += 8) { v += R.sd[j][i]; n++; } return v / n + 0.004; };
    const J = []; let total = 0; for (let j = 0; j < STRIPS; j++) { let w = 0; for (const q of qs) w += Math.max(0, along(R.strips[j], a, b, i => q * i / k).p - 1); if (w > 0) { J.push({ j, w, l: level(j, a, b), s: spread(j, a, b) }); total += w; } } if (!total) return { lo: -1, sum: 0 };
    const pow = (q, p, r) => { let re = 0, im = 0; for (let i = p; i < r; i++) { const t = TAU * q * i / k; re += z[i] * Math.cos(t); im -= z[i] * Math.sin(t); } return (re * re + im * im) / (r - p); }, rate = qs.map(q => Math.max(0, pow(q, a, b) - 1) / (b - a));
    let sum = 0, lo = -1, top = 0, see = 0; for (let r = Math.round(sh.y0); r - SEG >= 0; r -= SEG) { let vis = 0; for (const o of J) { const g = Math.min(1, level(o.j, r - SEG, r) / (o.l + 0.02)), t = Math.min(1.2, o.s / spread(o.j, r - SEG, r)); vis += o.w * g * g * t * t; } vis /= total; see += vis; qs.forEach((q, i) => { const e = rate[i] * SEG * vis, P = pow(q, r - SEG, r); sum += Math.log(1 + e) - P * e / (1 + e); }); if (sum > top) top = sum; if (lo < 0 && sum > 3) lo = r - SEG; }
    return { lo, sum: top, end: sum, see: see * SEG / Math.max(SEG, sh.y0) };
  }
  /* The exact factor: the one that keeps the patterns in step over the level part. */
  function sharpen(z, k, a, b, qs) {
    const pw = s => { let v = 0; for (const q of qs) { let re = 0, im = 0; for (let i = a; i < b; i++) { const p = TAU * q * (i - a) / s; re += z[i] * Math.cos(p); im -= z[i] * Math.sin(p); } v += re * re + im * im; } return v; };
    const u = k * k / (b - a) / Math.max(...qs); let v = -1, k1 = k; for (let i = -8; i <= 8; i++) { const w = pw(k + 0.2 * i * u); if (w > v) { v = w; k1 = k + 0.2 * i * u; } }
    for (let d = 0.1 * u, it = 0; it < 6; it++, d /= 2) for (const s of [k1 - d, k1 + d]) { const w = pw(s); if (w > v) { v = w; k1 = s; } }
    return k1;
  }

  /* acc → what the pixels say.
       k, y0, ramp, y1   an enlargement of whole rows that starts part-way down (found = true)
       blind             the rows above the start are too smooth to have kept a beat, so the start may
                         lie higher, or the whole picture may have been enlarged; back.lo: how much higher
       whole             the same factor from top to bottom but only vertically (the whole frame made
                         taller, or something the camera did)
       uniform           the picture was resized equally both ways at some point (harmless) */
  T.analyse = function (acc, crushed) {
    const H = acc.H, W = acc.W; if (H < 400 || W < 200) return { found: false, whole: null, uniform: null, lines: [], power: 0, tooSmall: true };
    const R = T.series(acc.row), C = T.series(acc.col), Rx = spectrum(C.plain, 0, W), Ry = spectrum(R.plain, 0, Math.round(0.3 * H));
    // does the camera's two-pixel colour pattern exist here? The columns still have it as it was.
    const v = Math.max(at(Rx, 0.5, 2), at(Ry, 0.5, 2)), two = acc.film ? 0.2 : v > 100 ? 0.6 : v > 30 ? 0.4 : v > 12 ? 0.2 : 0.03, o = steady(acc, R, C, two); return T.bend && !crushed ? T.bend.join(o, acc, R, C, two) : o;   // crushed: saved so hard that the file makes beats of its own
  };
  /* one factor, the same for all rows from some row on */
  function steady(acc, R, C, two) {
    const H = acc.H, W = acc.W, out = { found: false, whole: null, uniform: null, lines: [], power: 0 }, Sx = spectrum(C.z, 0, W), Sy = spectrum(R.z, 0, H);
    const real = l => l.v.coherence > 0.62 && l.v.strips >= 0.5 && l.v.light < Math.max(3, 0.03 * l.p);
    const lines = lineList(R, H, 13).filter(l => { l.v = vet(R, l.f, l.a, l.b); return real(l); });
    // columns read on the rows of each line only: a plain resize shows there at the same frequency
    const bands = {}; for (const l of lines) { const key = l.a + "-" + l.b; if (!bands[key]) bands[key] = l.b - l.a > 0.8 * H ? Sx : spectrum(T.series(acc.col, j => (j + 1) * H / STRIPS > l.a + 8 && j * H / STRIPS < l.b - 8).z, 0, W); l.x = Math.max(at(Sx, l.f, 1.2), at(bands[key], l.f, 1.2)); }
    const old = lines.filter(l => l.x > Math.max(9, 0.08 * l.p) || (l.x > 4.5 && l.x > 0.3 * l.p)).map(l => ({ f: l.f, p: l.p }));
    for (const l of peaks(Sx, 25, 3)) if (at(Sy, l.f, 1.2) > 7 && !old.some(o => Math.abs(o.f - l.f) < 2 / Math.min(W, H))) old.push({ f: l.f, p: l.p });
    if (old.length) out.uniform = old.slice(0, 6);
    const kin = l => old.some(o => { for (let m = 1; m <= 3; m++) for (let n = 0; n < 8; n++) if (Math.abs(fold(m * o.f + n / 8) - l.f) < 1.5 / (l.b - l.a) || Math.abs(fold(m * o.f - n / 8) - l.f) < 1.5 / (l.b - l.a)) return l.p < 3 * o.p; return false; });
    const vert = lines.filter(l => !kin(l)); out.lines = vert;
    if (!vert.length) return out;
    // the factor that explains the lines best
    const lead = vert[0], fam = Object.assign(families(old.map(o => o.f), two), { film: acc.film }), qall = [1].concat(fam.flatMap(F => F.q)); let a = lead.a, b = lead.b, S = spectrum(R.z, a, b), best = null, sh = null, ranked = [];
    for (let round = 0; round < 2; round++) {
      const strong = vert.filter(l => Math.min(l.b, b) - Math.max(l.a, a) > 0.5 * Math.min(l.b - l.a, b - a) && at(S, l.f, 1) > 13).slice(0, 8), cand = [];
      for (const l0 of (strong.length ? strong : [lead]).slice(0, 5)) for (const l of [maxima(S).reduce((p, q) => Math.abs(q.f - l0.f) < Math.abs(p.f - l0.f) ? q : p, { f: -9, p: 1 })]) for (const x of qall) for (const m of [0, 1, 2]) for (const sg of [1, -1]) { const f = m + sg * l.f; if (f <= 0.01) continue; const s = x / f; if (s >= S_MIN && s <= S_MAX) cand.push(judge(S, s, (0.12 + 0.5 / Math.sqrt(l.p)) / x, fam, strong)); }
      // a strong line may also be the copy of one that is hidden or was not trusted by itself
      { const done = new Set(cand.map(c => Math.round(c.s * 2500))); for (const l of strong.slice(0, 3)) for (let n = -7; n < 8; n++) { if (!n) continue; const g = fold(l.f + n / 8); if (g < 0.022) continue; for (const x of [1, 0.5, 0.125]) for (const m of [0, 1, 2]) for (const sg of [1, -1]) { const f = m + sg * g; if (f <= 0.01) continue; const s = x / f, key = Math.round(s * 2500); if (s < S_MIN || s > S_MAX || done.has(key)) continue; done.add(key); cand.push(judge(S, s, (0.12 + 0.5 / Math.sqrt(l.p)) / x, fam, strong)); } } }
      if (!cand.length) return out; cand.sort((p, q) => q.e - p.e); ranked = [cand[0]]; for (const c of cand) if (ranked.length < 4 && !ranked.some(r => Math.abs(r.s / c.s - 1) < 0.012)) ranked.push(c);
      best = ranked[0]; if (best.e < 1.5) return out;
      // every matched line gives the factor; those at high q are the sharper gauges
      let ws = 0, ss = 0; for (const h of best.hit) if (!h.d) { const f0 = h.q / best.s, m = Math.round(f0), sg = f0 >= m ? 1 : -1; let i = Math.round(h.f * S.nf), r = Math.ceil(S.nf / S.n); for (let q = i - r; q <= i + r; q++) if (S.P[q] > S.P[i]) i = q; const s = h.q / (m + sg * i / S.nf), w = (h.q * S.n) ** 2 * Math.min(h.p, 60); if (Math.abs(s / best.s - 1) < 0.004) { ws += w; ss += w * s; } }
      let k = ws ? ss / ws : best.s; // patterns to follow row by row: the beat if it can be seen, and the strongest others. A line of an earlier resize also exists above the band, so it only serves when the two are far enough apart.
      const own = h => old.some(o => Math.abs(o.f - h.q) < 1e-6 || Math.abs(1 - o.f - h.q) < 1e-6), ok = best.hit.filter(h => !h.d && h.q <= 1 && (!own(h) || h.q * (1 - 1 / best.s) > 0.05)).sort((p, q) => (q.q === 1 && q.p > 12 ? 1e9 : q.p) - (p.q === 1 && p.p > 12 ? 1e9 : p.p)), qs = ok.slice(0, 3).map(h => h.q); if (!qs.length) qs.push(1);
      k = sharpen(R.z, k, round ? Math.round(a + 0.3 * (b - a)) : a, b, qs); sh = shape(R.w || (R.w = whiten(R.z, Sy)), k, qs, H, a, b); sh.qs = qs; out.k = k;
      const na = Math.max(0, Math.min(sh.y0 + sh.ramp + 4, sh.y1 - 220)), nb = sh.y1; if (round) break; a = na; b = nb; S = spectrum(R.z, a, b);
    }
    // a beat close to the block grid leaks upward through the grid's removal: take the grid out in another way and look for the start again
    const tight = m => Math.min(...sh.qs.map(q => off(fold(q / out.k), m)));
    if (tight(16) < 0.007 || (acc.film && tight(64) < 0.0018)) for (const how of [-1, 0]) { const y = sh.y0, Q = T.series(acc.row, null, how || Math.max(160, y)), n = shape(whiten(Q.z, spectrum(Q.z, 0, H)), out.k, sh.qs, H, Math.max(0, Math.min(y + sh.ramp + 4, sh.y1 - 220)), sh.y1); n.qs = sh.qs; if (n.y0 > y + 8 && !(sh.ramp && !n.ramp)) sh = n; else break; }   // the leak can only make the start look too early
    out.power = lead.p; out.coherence = lead.v.coherence; out.strips = lead.v.strips; out.hits = best.hit.length; out.beat = best.beat; out.score = best.e; out.shape = sh;
    out.ranked = ranked.map(r => ({ s: r.s, e: r.e, beat: r.beat, hit: r.hit })); out.margin = ranked[1] ? best.e - ranked[1].e : 99; if (out.margin < 2.5) out.rival = ranked[1].s;                       // two factors explain it nearly as well
    const B = out.back = backing(acc.row, R, out.k, sh.qs, sh, R.w); out.blind = B.sum < 3;
    if (sh.y0 < 0.09 * H) { out.whole = { k: out.k, power: lead.p, sure: lead.p >= 28 && best.e >= 5 && out.margin >= NEED(out.k) }; return out; }
    // for showing: the spectrum of the rows above the start and of the enlarged rows, 0..0.5, strongest value in each of 160 steps
    const thin = (a, b) => { if (b - a < 200) return null; const S = spectrum(R.z, a, b), o = new Array(160).fill(0); for (let i = Math.round(0.02 * S.nf); i < S.M; i++) { const q = Math.min(159, Math.floor(i / S.nf * 320)); if (S.P[i] > o[q]) o[q] = S.P[i]; } return o.map(v => Math.round(v * 10) / 10); };
    out.above = thin(0, Math.round(sh.y0)); out.below = thin(Math.round(Math.min(sh.y0 + sh.ramp, sh.y1 - 220)), Math.round(sh.y1)); out.line = fold(1 / out.k);
    out.found = true; out.y0 = sh.y0; out.ramp = sh.ramp; out.y1 = sh.y1;
    // two different questions. clear: something was certainly enlarged here. sure: and the factor is this one.
    // (on 386 directly saved photos with a known stretch, 19 of 20 factors that pass "sure" were right)
    out.clear = lead.p >= 28 && best.e >= 5 && sh.y1 - sh.y0 >= Math.max(200, 0.07 * H);
    // In films a strong beat may stand quite alone. And a codec carries the block grid of a full picture along with a slow zoom,
    // which looks like a factor just above 1, or just around 2.
    // A net or a grating in the picture has overtones, and then the lines at half or a third of the frequency are stronger still.
    if (acc.film) out.clear = (out.clear || (lead.p >= 50 && best.e >= 3 && best.beat >= 0.5 * lead.p && !old.some(o => o.p > lead.p) && sh.y1 - sh.y0 >= Math.max(200, 0.07 * H))) && out.k > 1.07 && Math.abs(out.k - 2) > 0.15 && [2, 3].every(m => at(S, lead.f / m, 1.5) < 1.2 * lead.p);
    out.sure = out.clear && out.margin >= NEED(out.k); return out;
  }

  if (typeof module !== "undefined" && module.exports) module.exports = AF;
})(typeof globalThis !== "undefined" ? globalThis : this);
