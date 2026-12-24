/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* Ruler 1 for films: the same trace, read from many frames at once. No DOM. */
(function (root) {
  "use strict";
  const AF = root.AF || (root.AF = {}), T = AF.trace, STRIPS = 16, CLIP = 8, TAU = 2 * Math.PI, F = T.film = {};

  /* What a frame leaves behind is small: whole numbers that fit into two bytes. */
  F.begin = (W, H) => { const at = n => Int32Array.from({ length: STRIPS + 1 }, (v, j) => Math.ceil(j * n / STRIPS)); return { W, H, frames: [], xs: at(W), ys: at(H) }; };
  /* the same numbers as T.tile gathers, for one whole frame */
  F.add = function (film, g) {
    const { W, H, xs, ys } = film, mk = n => ({ A: new Uint16Array(n * STRIPS), L: new Uint16Array(n * STRIPS), B: new Uint16Array(n * STRIPS) }), row = mk(H), col = mk(W), ca = new Int32Array(W), cb = new Int32Array(W), cl = new Int32Array(W);
    for (let s = 0; s < STRIPS; s++) {
      ca.fill(0); cb.fill(0); cl.fill(0);
      for (let y = Math.max(1, ys[s]), e = Math.min(H - 1, ys[s + 1]); y < e; y++) for (let j = 0; j < STRIPS; j++) {
        let a = 0, b = 0, l = 0; const x1 = Math.min(W - 1, xs[j + 1]);
        for (let x = Math.max(1, xs[j]), i = y * W + x; x < x1; x++, i++) {
          const v = g[i], c = v << 1; let d = c - g[i - W] - g[i + W], h = c - g[i - 1] - g[i + 1]; if (d < 0) d = -d; if (h < 0) h = -h;
          if (d <= 1) b++; a += d < CLIP ? d : CLIP; l += v; if (h <= 1) cb[x]++; ca[x] += h < CLIP ? h : CLIP; cl[x] += v;
        } const q = y * STRIPS + j; row.A[q] = a; row.B[q] = b; row.L[q] = l;
      }
      for (let x = 1, q = STRIPS + s; x < W - 1; x++, q += STRIPS) { col.A[q] = ca[x]; col.B[q] = cb[x]; col.L[q] = cl[x]; }
    }
    film.frames.push({ row, col });
  };

  /* The sum over the frames, each strip of columns with weights of its own: w[t][0] for even strips, w[t][1] for odd ones. */
  F.sum = function (film, w) {
    const { W, H, frames } = film, acc = T.begin(W, H), cx = new Float64Array(STRIPS), cy = new Float64Array(STRIPS), tot = [0, 0];
    for (let x = 1; x < W - 1; x++) cx[acc.sx[x]]++; for (let y = 1; y < H - 1; y++) cy[Math.min(STRIPS - 1, Math.floor(y * STRIPS / H))]++;
    frames.forEach((f, t) => {
      const g = w ? w[t] : [1, 1], m = (g[0] + g[1]) / 2; if (!m) return; tot[0] += g[0]; tot[1] += g[1];
      for (const q of ["A", "B", "L"]) { const a = acc.row[q], b = f.row[q], c = acc.col[q], d = f.col[q]; for (let i = 0; i < a.length; i += 2) { a[i] += g[0] * b[i]; a[i + 1] += g[1] * b[i + 1]; } for (let i = 0; i < c.length; i++) c[i] += m * d[i]; }
    });
    for (let y = 1; y < H - 1; y++) for (let j = 0; j < STRIPS; j++) acc.row.C[y * STRIPS + j] = tot[j & 1] * cx[j];
    for (let x = 1; x < W - 1; x++) for (let j = 0; j < STRIPS; j++) acc.col.C[x * STRIPS + j] = (tot[0] + tot[1]) / 2 * cy[j];
    acc.row.big = acc.col.big = 64; acc.film = true; return acc;
  };

  /* the row statistics of a few neighbouring frames together */
  function few(film, fs) {
    const { W, H } = film, acc = T.begin(W, H), cx = new Float64Array(STRIPS); for (let x = 1; x < W - 1; x++) cx[acc.sx[x]] += fs.length;
    for (const f of fs) for (const q of ["A", "B", "L"]) { const a = acc.row[q], b = f.row[q]; for (let i = 0; i < a.length; i++) a[i] += b[i]; }
    for (let y = 1; y < H - 1; y++) for (let j = 0; j < STRIPS; j++) acc.row.C[y * STRIPS + j] = cx[j]; acc.row.big = 64; return acc.row;
  }
  /* the noise around every frequency */
  function level(P, nf, n) {
    const u = nf / n, M = nf >> 1, hw = Math.round(Math.max(24 * u, 0.012 * nf)), step = Math.max(1, hw >> 2), v = [], o = new Float32Array(M + 1);
    for (let i = 0; i <= M + step; i += step) { const s = []; for (let q = Math.max(2, i - hw); q < Math.min(M, i + hw); q += Math.max(1, u >> 1)) s.push(P[q]); v.push(T._.median(s) / Math.LN2 + 1e-12); }
    for (let i = 0; i <= M; i++) { const k = Math.floor(i / step), f = i / step - k; o[i] = v[k] * (1 - f) + v[k + 1] * f; } return o;
  }
  /* Spectra of many series over the rows a..b, every one divided by the noise they have in common */
  function spectra(zs, a, b) {
    const n = b - a; let nf = 256; while (nf < 2 * n) nf <<= 1; const M = nf >> 1, fft = T.fft(nf), h = Float64Array.from({ length: n }, (v, i) => 0.5 - 0.5 * Math.cos(TAU * (i + 0.5) / n)), mean = new Float32Array(M + 1), X = zs.map(z => {
      const re = new Float64Array(nf), im = new Float64Array(nf); for (let i = 0; i < n; i++) re[i] = z[a + i] * h[i]; fft(re, im); let e = 0; for (let i = 0; i <= M; i++) e += re[i] * re[i] + im[i] * im[i]; const g = 1 / Math.sqrt(e / M || 1), r = new Float32Array(M + 1), q = new Float32Array(M + 1); for (let i = 0; i <= M; i++) { r[i] = re[i] * g; q[i] = im[i] * g; mean[i] += (r[i] * r[i] + q[i] * q[i]) / zs.length; } return { r, q }; });
    const v = level(mean, nf, n); for (let i = 0; i <= M; i++) v[i] = 1 / Math.sqrt(v[i]); for (const { r, q } of X) for (let i = 0; i <= M; i++) { r[i] *= v[i]; q[i] *= v[i]; } return { X, nf, n, M };
  }
  /* Which frames agree on a line? After every full picture a codec mostly moves old picture parts around, and
     the trace in them moves along: such frames blur the sum. The weights are learnt on one half of the
     strips and used on the other, so chance agreement gains nothing by it. */
  F.lines = function (film) {
    const H = film.H, N = film.frames.length, U = N >= 40 ? 2 : 1, out = []; if (!film.half) { film.half = []; for (let t = 0; t < N; t += U) { const st = few(film, film.frames.slice(t, t + U)); film.half.push([T.series(st, j => !(j & 1)).z, T.series(st, j => j & 1).z]); } }
    for (const [p, q] of [[0, 1], [0.3, 1], [0.5, 1], [0.7, 1], [0.3, 0.75]]) {
      const a = Math.round(p * H), b = Math.round(q * H) - (q === 1 ? 2 : 0); if (b - a < 256) continue; const E = spectra(film.half.map(z => z[0]), a, b), O = spectra(film.half.map(z => z[1]), a, b), { nf, n, M } = E, K = E.X.length, S = new Float32Array(M + 1), V = new Float32Array(2 * (M + 1));
      for (let i = 0; i <= M; i++) {
        let ur = 0, ui = 0; for (let t = 0; t < K; t++) { const r = E.X[t].r[i] + O.X[t].r[i], m = E.X[t].q[i] + O.X[t].q[i], g = Math.sqrt(r * r + m * m); ur += g * r; ui += g * m; } const g = Math.hypot(ur, ui) || 1; ur /= g; ui /= g; V[2 * i] = ur; V[2 * i + 1] = ui;
        let yr = 0, yi = 0, w2 = 1e-9; for (let t = 0; t < K; t++) { const e = E.X[t], o = O.X[t], we = Math.max(0, e.r[i] * ur + e.q[i] * ui), wo = Math.max(0, o.r[i] * ur + o.q[i] * ui); yr += wo * e.r[i] + we * o.r[i]; yi += wo * e.q[i] + we * o.q[i]; w2 += we * we + wo * wo; } S[i] = (yr * yr + yi * yi) / w2;
      }
      const v = level(S, nf, n); for (let i = 0; i <= M; i++) S[i] /= v[i];
      const Y = { P: S, nf, n, M, big: 64 }; for (const l of T._.peaks(Y, 12)) {
        if (T._.sideline(Y, l.f, l.p)) continue;
        const i = Math.round(l.f * nf), w = []; for (let t = 0; t < N; t++) { const k = Math.floor(t / U), e = E.X[k], o = O.X[k]; w.push([Math.max(0, o.r[i] * V[2 * i] + o.q[i] * V[2 * i + 1]), Math.max(0, e.r[i] * V[2 * i] + e.q[i] * V[2 * i + 1])]); } out.push({ f: l.f, p: l.p, a, b, w });
      }
    }
    out.sort((x, y) => y.p - x.p); return out;
  };
  /* Only frames of the shot the film begins with, and none twice. */
  F.shot = function (film) {
    const { H, frames } = film, map = frames.map(f => { const o = new Float32Array(16 * STRIPS), L = f.row.L; for (let y = 0; y < H; y++) { const r = Math.min(15, Math.floor(y * 16 / H)) * STRIPS; for (let j = 0; j < STRIPS; j++) o[r + j] += L[y * STRIPS + j]; } const g = 16 / H / Math.max(1, film.W / STRIPS); for (let i = 0; i < o.length; i++) o[i] *= g; return o; });
    const far = (a, b) => { let v = 0; for (let i = 0; i < a.length; i++) v += Math.abs(a[i] - b[i]); return v / a.length; }, same = (a, b) => { for (let i = 0; i < a.length; i += 7) if (a[i] !== b[i]) return false; return true; }, step = map.map((m, t) => t ? far(m, map[t - 1]) : 0), usual = T._.median(step.slice(1)) || 0, shots = [[]];
    frames.forEach((f, t) => { if (t && step[t] > 9 && step[t] > 6 * usual) shots.push([]); if (t && step[t] === 0 && same(f.row.A, frames[t - 1].row.A)) return; shots[shots.length - 1].push(f); });
    const s = shots[0].length >= 12 ? shots[0] : shots.reduce((p, q) => q.length > p.length ? q : p); return { W: film.W, H, frames: s, xs: film.xs, ys: film.ys };
  };
  /* film → what its pixels say, in the words of T.analyse. Three readings: all frames alike, and twice the frames that agree
     best on one line. The clearest one counts; if another is just as certain of something else, both stay open. */
  F.read = function (film) {
    const s = F.shot(film), H = s.H, n = s.frames.length, seen = [], rate = o => !o.found ? (o.whole && o.whole.sure ? 0.5 : 0) : (o.sure ? 3e6 : o.clear ? 2e6 : 1e6) + Math.min(9e5, o.power); if (n < 6) return { found: false, whole: null, uniform: null, lines: [], power: 0, frames: n, few: true };
    const all = [T.analyse(F.sum(s))]; if (!(all[0].sure && !all[0].blind && all[0].power > 300)) for (const l of F.lines(s)) { if (seen.length > 1) break; if (seen.some(f => Math.abs(f - l.f) < 3 / H)) continue; seen.push(l.f); all.push(T.analyse(F.sum(s, l.w))); }
    const o = all.reduce((p, q) => rate(q) > rate(p) ? q : p), way = q => ({ y0: q.y0, y1: q.y1, k: q.k, ramp: q.ramp || 0, kx: 1, curve: q.curve }); o.frames = n;
    const no = o.found && all.find(q => q !== o && q.found && q.sure && Math.abs(q.k / o.k - 1) > 0.015 && AF.apart(way(q), way(o), H) > 0.02 * H); if (no) { o.sure = false; o.margin = 0; o.ranked = [o.ranked[0], { s: no.k, e: no.score || 0, p: way(no) }]; }
    return o;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = AF;
})(typeof globalThis !== "undefined" ? globalThis : this);
