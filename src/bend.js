/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* Ruler 1, second half: the pixel trace when the factor changes from row to row. No DOM.

   With one factor s the beat is one sharp line at 1/s. When the factor fades in, the line glides, and
   a spectrum of many rows smears it out. So instead of looking for a line, follow it: for a proposed
   way s(y) down the picture the beat's phase at row y is the original row u(y), the sum of 1/s above
   it, and everything that was blended adds up in step along the right way and along no other.

     table    how strongly each short stretch of rows swings at every frequency and every glide
     follow   the best way from top to bottom, no shape assumed: the factor may rise once and fall once
     shapes   the same for the usual shapes, which finds weaker traces
     polish   knots every couple of hundred rows, moved until all rows are in step
     rank     which way is the most believable, given what photos pulled by a known factor look like */
(function (root) {
  "use strict";
  const AF = root.AF || (root.AF = {}), T = AF.trace, { spectrum, peaks, at, whiten, along } = T._;
  const TAU = 2 * Math.PI, fold = f => Math.abs(f - Math.round(f));
  const NF = 512, F = NF >> 1, L = 160, HOP = 80, DC = 1e-4, J = 16, M = 2 * J + 1;           // windows of 160 rows, 33 rates of glide
  const S0 = 1.044, DS = 0.006, NS = 142, DA = 1.6e-4, A = 12, NA = 2 * A + 1, N = NS * NA;   // factors 1.044 to 1.89, and how fast they change

  /* A way: factor 1 above y0; S[0] right below it (1: it fades in, more: a clean cut); straight between the knots Y, S. */
  const seg = (a, b, y0, y1, s0, s1) => { const g = (s1 - s0) / (y1 - y0), p = s0 + g * (a - y0), q = s0 + g * (b - y0); return Math.abs(q - p) < 1e-7 ? (b - a) / p : (b - a) * Math.log(q / p) / (q - p); };
  const factor = (w, y) => { if (y <= w.y0) return 1; const Y = w.Y, S = w.S; let i = 1; while (i < Y.length - 1 && Y[i] < y) i++; const t = Math.max(0, Math.min(1, (y - Y[i - 1]) / (Y[i] - Y[i - 1]))); return S[i - 1] * (1 - t) + S[i] * t; };
  /* a clean cut or a straight fade, perhaps ending above the bottom, as knots */
  function wayOf(p, H) {
    const Y = [p.y0], S = [p.ramp ? 1 : p.k], end = p.y1 && p.y1 < H - 4 ? p.y1 : H; if (p.ramp && p.y0 + p.ramp < end - 2) { Y.push(p.y0 + p.ramp); S.push(p.k); }
    Y.push(end); S.push(p.k); if (end < H) { Y.push(end + 1, H); S.push(1, 1); } return { y0: p.y0, Y, S };
  }
  /* factor s, its slope d and the original rows u at the given rows y (ascending) */
  function trail(y, w) {
    const n = y.length, s = new Float64Array(n).fill(1), d = new Float64Array(n), u = new Float64Array(n), Y = w.Y, S = w.S, K = Y.length; let i = 1, acc = w.y0, from = w.y0;
    for (let t = 0; t < n; t++) { const v = y[t]; if (v <= w.y0) { u[t] = v; continue; } while (i < K - 1 && Y[i] < v) { acc += seg(from, Y[i], Y[i - 1], Y[i], S[i - 1], S[i]); from = Y[i]; i++; } acc += seg(from, v, Y[i - 1], Y[i], S[i - 1], S[i]); from = v; const g = (S[i] - S[i - 1]) / (Y[i] - Y[i - 1]); s[t] = S[i - 1] + g * (v - Y[i - 1]); d[t] = g; u[t] = acc; }
    return { s, d, u };
  }

  /* Lines that the columns show as well come from an equal resize or from the camera, not from pulling rows: take them out of z. */
  function quiet(z, C) {
    const H = z.length, W = C.z.length, Sx = spectrum(C.z, 0, W), Sy = spectrum(z, 0, H), sm = Math.min(H, W), half = 260;
    for (const l of peaks(Sx, 11, 1)) {
      if (!(at(Sy, l.f, 1.5 / sm * Sy.n) > 6 || l.p > 40)) continue; let b = -1, f = l.f; for (let i = Math.max(1, Math.round((l.f - 2 / sm) * Sy.nf)); i <= Math.min(Sy.M, (l.f + 2 / sm) * Sy.nf); i++) if (Sy.P[i] > b) { b = Sy.P[i]; f = i / Sy.nf; }
      const a = new Float64Array(H + 1), c = new Float64Array(H + 1); for (let i = 0; i < H; i++) { const t = TAU * f * i; a[i + 1] = a[i] + z[i] * Math.cos(t); c[i + 1] = c[i] - z[i] * Math.sin(t); }
      for (let i = 0; i < H; i++) { const p = Math.max(0, i - half), q = Math.min(H, i + half + 1), re = 2 * (a[q] - a[p]) / (q - p), im = 2 * (c[q] - c[p]) / (q - p), t = TAU * f * i; z[i] -= re * Math.cos(t) - im * Math.sin(t); }
    }
  }
  /* Complex swing of every window at every frequency and glide, phase measured at the window's middle, plain noise = 1 */
  function table(z) {
    const H = z.length, n = Math.floor((H - L) / HOP) + 1, X = new Float32Array(n * M * F * 2), fft = T.fft(NF), re = new Float64Array(NF), im = new Float64Array(NF), h = new Float64Array(L); let e = 0; for (let i = 0; i < L; i++) { h[i] = 0.5 - 0.5 * Math.cos(TAU * (i + 0.5) / L); e += h[i] * h[i]; } const off = H - L - (n - 1) * HOP, k = 1 / Math.sqrt(e);
    const pc = new Float64Array(F), ps = new Float64Array(F); for (let f = 0; f < F; f++) { const t = TAU * f / NF * (L / 2 - 0.5); pc[f] = Math.cos(t); ps[f] = Math.sin(t); }
    for (let j = 0; j < M; j++) {
      const a = new Float64Array(L), b = new Float64Array(L); for (let i = 0; i < L; i++) { const x = i - L / 2 + 0.5, p = Math.PI * (j - J) * DC * x * x; a[i] = Math.cos(p) * h[i] * k; b[i] = -Math.sin(p) * h[i] * k; }
      for (let w = 0; w < n; w++) { const o = off + w * HOP; re.fill(0); im.fill(0); for (let i = 0; i < L; i++) { const v = z[o + i]; re[i] = v * a[i]; im[i] = v * b[i]; } fft(re, im); const q = (w * M + j) * F * 2; for (let f = 0; f < F; f++) { X[q + 2 * f] = re[f] * pc[f] - im[f] * ps[f]; X[q + 2 * f + 1] = re[f] * ps[f] + im[f] * pc[f]; } }
    }
    // what is there in most windows alike (what is left of the block grid, equal resizes) is background: divide it out
    { const v = new Float32Array(n), r = Math.floor(0.35 * n), Q = M * F, lev = new Float32Array(Q); for (let q = 0; q < Q; q++) { for (let w = 0; w < n; w++) { const i = (w * Q + q) * 2; v[w] = X[i] * X[i] + X[i + 1] * X[i + 1]; } lev[q] = Float32Array.from(v).sort()[r] / 0.431; }
      for (let j = 0; j < M; j++) for (let f = 0; f < F; f++) { let m = 0, c = 0; for (let d = -1; d <= 1; d++) { const g = f + d; if (g >= 0 && g < F) { m += lev[j * F + g]; c++; } } m /= c; if (m > 1.25) { const s = 1 / Math.sqrt(m / 1.25); for (let w = 0; w < n; w++) { const i = (w * Q + j * F + f) * 2; X[i] *= s; X[i + 1] *= s; } } } }
    return { X, n, H, y: Float64Array.from({ length: n }, (v, w) => off + w * HOP + L / 2 - 0.5) };
  }

  /* Next to a multiple of 1/8 or 1/16 a steady line may be the file's own block grid: such windows say nothing. In films (2) also at 1/32. */
  let FILM = 0;
  const grid = new Uint8Array(F + 1); for (let b = 0; b <= F; b++) { const f = b / NF; if (fold(f * 8) / 8 < 0.0068 || fold(f * 16) / 16 < 0.0025) grid[b] = 1; else if (fold(f * 32) / 32 < 0.0015) grid[b] = 2; }
  /* The patterns a pulled photo carries, in cycles per original row: the blending itself (1), the camera's two-pixel
     pattern (1/2), the block grid of an earlier save (n/8); each may be copied to + m/8 by the grid of the last save. */
  const QS = [1, 0.5, 0.125, 0.25, 0.375, 0.625, 0.75, 0.875];
  /* The cell of a pattern in the table for factor s changing by d per row: index, or -1 where it cannot be seen. mirrored: the frequency was folded back into the table. */
  let mirrored = false; function cell(q, m, s, d) { let f = q / s + m / 8, c = -q * d / (s * s); f -= Math.round(f); mirrored = f < 0; if (mirrored) { f = -f; c = -c; } const j = Math.round(c / DC) + J, b = Math.round(f * NF); return j < 0 || j >= M || b >= F || f < 0.04 || ((grid[b] === 1 || (FILM && grid[b])) && Math.abs(c) < 1.5e-4) ? -1 : j * F + b; }
  /* Power of one pattern along a way, all windows in step (group 0) or in step only within groups. Plain noise = 1 per group. */
  function sum(tab, t, q, m, group) {
    const { X, n, y } = tab; let v = 0, re = 0, im = 0, k = 0, c = 0, g = 0;
    for (let w = 0; w < n; w++) {
      const s = t.s[w]; if (s < 1.04) continue; const l = cell(q, m, s, t.d[w]); if (l < 0) continue;
      const i = (w * M * F + l) * 2, xr = X[i], xi = mirrored ? -X[i + 1] : X[i + 1], ph = -TAU * ((q * t.u[w] + m * y[w] / 8) % 1), cr = Math.cos(ph), ci = Math.sin(ph); re += xr * cr - xi * ci; im += xr * ci + xi * cr; k++; c++; if (group && k === group) { v += (re * re + im * im) / k; g++; re = im = k = 0; }
    }
    if (k) { v += (re * re + im * im) / k; g++; } return { v: v / 1.33, n: c, g };                       // 1.33: neighbouring windows overlap
  }

  /* ------------------------------------------------------------ candidates: any shape */
  const CAR = []; for (const q of [1, 0.5]) for (let m = 0; m < 8; m++) CAR.push([q, m]); for (const q of QS.slice(2)) for (const m of [0, 1, 7]) CAR.push([q, m]);
  const sOf = i => S0 + i * DS, dOf = j => (j - A) * DA, CELL = [];
  const cells = () => CELL[FILM] || (CELL[FILM] = CAR.map(([q, m]) => { const o = new Int32Array(N); for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) o[i * NA + j] = cell(q, m, sOf(i), dOf(j)); return o; }));
  const EV = new Float64Array(512); for (let i = 0; i < 512; i++) EV[i] = Math.exp(i / 8 * 0.8) / 5;                     // likelihood of a power reading if a line of unknown strength is there
  /* Best way down when pattern c shows with chance w[c]. All patterns vote for the same factor. Rising first, then falling. */
  function follow(tab, w) {
    const { X, n } = tab, CC = cells(), use = CAR.map((c, i) => i).filter(i => w[i] > 0.02), back = [], jump = 7, turn = 0.7, slip = 0.35, row = new Uint16Array(M * F), N2 = 2 * N; let V = null, best = { v: 0, w: -1, q: -1 };
    for (let t = 0; t < n; t++) {
      for (let i = 0, p = t * M * F * 2; i < M * F; i++, p += 2) { const v = (X[p] * X[p] + X[p + 1] * X[p + 1]) * 8; row[i] = v > 511 ? 511 : v; }
      const E = new Float32Array(N).fill(-0.35); for (const c of use) { const l = CC[c], g = new Float32Array(512); for (let i = 0; i < 512; i++) g[i] = Math.min(9, Math.log(1 - w[c] + w[c] * EV[i])); for (let q = 0; q < N; q++) if (l[q] >= 0) E[q] += g[row[l[q]]]; }
      const Q = new Float32Array(N2).fill(-1e9), B = new Int32Array(N2).fill(-1);
      for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) {
        const s = sOf(i), d = dOf(j), q = i * NA + j;
        for (let ph = 0; ph < 2; ph++) {
          if (ph ? j > A : j < A) continue; let v = -1e9, b = -1; if (!ph) { v = d > 0 && s - d * HOP * 1.6 < 1.05 ? -2.5 : j === A ? -jump : -1e9; b = -2; }                       // begins here: rising out of 1, or a clean cut
          if (V) for (let e = -2; e <= 2; e++) { const k = j + e; if (k < 0 || k >= NA) continue; const x = (s - (d + dOf(k)) / 2 * HOP - S0) / DS, r = Math.round(x); for (let z = -1; z <= 1; z++) { const g = r + z; if (g < 0 || g >= NS) continue; const c = turn * Math.abs(e) + slip * Math.abs(g - x); for (let o = 0; o <= ph; o++) { const u = V[o * N + g * NA + k] - c - (o !== ph ? 1.5 : 0); if (u > v) { v = u; b = o * N + g * NA + k; } } } }
          Q[ph * N + q] = v + E[q]; B[ph * N + q] = b;
        }
      }
      back.push(B); V = Q; for (let q = 0; q < N2; q++) { if (Q[q] <= best.v) continue; const s = sOf(((q % N) / NA) | 0), d = dOf((q % N) % NA), end = t === n - 1 ? 0 : d < 0 && s + d * HOP * 1.6 < 1.06 ? -2 : -jump; if (Q[q] + end > best.v) best = { v: Q[q] + end, w: t, q }; }
    }
    const s = new Float64Array(n).fill(1), d = new Float64Array(n); let q = best.q, first = -1; for (let t = best.w; t >= 0 && q >= 0; t--) { s[t] = sOf(((q % N) / NA) | 0); d[t] = dOf((q % N) % NA); first = t; q = back[t][q]; } return { v: best.v, s, d, first, last: best.w };
  }
  /* Which patterns show is not known beforehand: start from three guesses and learn it from the way found. */
  function walks(tab) {
    const near = m => m === 1 || m === 7, base = [([q, m]) => q === 1 ? (m ? near(m) ? 0.3 : 0.12 : 0.7) : q === 0.5 && !m ? 0.2 : 0, ([q, m]) => q === 0.5 ? (m ? near(m) ? 0.25 : 0.06 : 0.8) : q === 1 ? (m ? near(m) ? 0.15 : 0.05 : 0.4) : 0, ([q, m]) => q === 1 ? (m ? near(m) ? 0.15 : 0.05 : 0.4) : q === 0.5 ? 0 : m ? 0.25 : 0.6], out = [];
    for (const b of base) {
      const w0 = CAR.map(b); let w = w0, r = null; for (let it = 0; it < 2; it++) {
        r = follow(tab, w); if (r.first < 0 || it) break;
        w = CAR.map(([q, m], i) => { let v = 0, k = 0; for (let t = r.first; t <= r.last; t++) { const l = cells()[i][Math.round((r.s[t] - S0) / DS) * NA + Math.round(r.d[t] / DA) + A]; if (l < 0) continue; const p = (t * M * F + l) * 2; v += tab.X[p] * tab.X[p] + tab.X[p + 1] * tab.X[p + 1]; k++; } const x = Math.min(0.92, Math.max(0, (k ? v / k : 0) - 1.6) / 6); return Math.max(q === 1 && !m ? 0.25 : 0, x > 0.12 ? x : w0[i] * 0.4); });
      } if (r && r.first >= 0) out.push(r);
    } return out;
  }

  /* knots from the factors at the window centres; the start is either a fade out of 1 or a clean cut */
  function knots(tab, r, cut) {
    const y = tab.y, H = tab.H, f = r.first, y0 = cut ? (f ? y[f] - HOP / 2 : 4) : Math.max(4, y[f] - Math.min(L, (r.s[f] - 1) / Math.max(r.d[f], 1.6e-4))), Y = [y0], S = [cut ? r.s[f] : 1], m = pieces(H - y0, H);
    for (let i = 1; i <= m; i++) { const v = y0 + (H - y0) * i / m, x = (v - y[0]) / HOP, k = Math.max(f, Math.min(tab.n - 1, Math.floor(x))), j = Math.min(tab.n - 1, k + 1), t = Math.max(0, Math.min(1, x - k)); Y.push(v); S.push(Math.max(1, r.s[k] * (1 - t) + r.s[j] * t)); } return { y0, Y, S };
  }

  /* ------------------------------------------------------------ candidates: the usual shapes */
  const G = [t => t, t => t * t * (3 - 2 * t), t => t < 1 ? Math.sin(Math.PI * t) : 0], dG = [() => 1, t => 6 * t * (1 - t), t => t < 1 ? Math.PI * Math.cos(Math.PI * t) : 0], after = (p, k) => p.sh === 2 ? 1 : k, LEAD = [[1, 0], [0.5, 0], [1, 1], [1, 7], [0.125, 0], [0.125, 1], [0.25, 0]];
  /* a shape as knots, no more than it needs: start y0, risen to k after R rows, straight (sh 0) or eased (1), or risen and gone again (2) */
  function fromShape(p, H) {
    const y0 = p.y0, R = Math.max(0, p.R || 0), sh = p.sh || 0; if (R <= 0.02 * H) return { y0, Y: [y0, H], S: [p.k, p.k] };
    const Y = [y0], S = [1], m = sh ? Math.max(3, Math.min(sh === 2 ? 10 : 7, Math.round(R / 70))) : 1, f = t => 1 + (p.k - 1) * G[sh](t); for (let i = 1; i <= m; i++) { const v = y0 + R * i / m; if (v > H - 25) break; Y.push(v); S.push(f(i / m)); } Y.push(H); S.push(y0 + R > H ? f((H - y0) / R) : after(p, p.k)); return { y0, Y, S };
  }
  /* what each window says about factor s (steps of 0.003) changing by d per row (steps of 0.00008), for every leading pattern */
  const FS = 240, FD = 25, FN = 2 * FD + 1, NL = LEAD.length, FCS = [];
  function votes(tab) {
    let FC = FCS[FILM]; if (!FC) { FC = FCS[FILM] = new Int32Array(FS * FN * NL); for (let a = 0, o = 0; a < FS; a++) for (let b = -FD; b <= FD; b++) for (const [q, m] of LEAD) FC[o++] = cell(q, m, 1.05 + (a + 0.5) * 0.003, b * 8e-5); }
    const { X, n } = tab, V = new Float32Array(n * FC.length), P = new Float32Array(M * F); for (let w = 0, o = 0; w < n; w++) { for (let i = 0, p = w * M * F * 2; i < M * F; i++, p += 2) P[i] = Math.min(9, Math.log(0.2 + 0.2 * Math.exp(0.75 * Math.min(50, X[p] * X[p] + X[p + 1] * X[p + 1])))); for (let i = 0; i < FC.length; i++, o++) V[o] = FC[i] < 0 ? -0.3 : P[FC[i]]; } return V;
  }
  function shapes(tab) {
    const { n, H, y } = tab, V = votes(tab), by = LEAD.map(() => []), pick = [], Rs = [0.04, 0.07, 0.1, 0.14, 0.19, 0.25, 0.32, 0.4, 0.5, 0.62, 0.76, 0.92, 1.15, 1.5], v = new Float64Array(NL);
    for (let sh = 0; sh < 3; sh++) for (let a = 0.04; a < 0.86; a += 0.02) for (const r of Rs) {
      if (sh === 2 && (r < 0.24 || a + r > 1.15)) continue; const y0 = a * H, R = r * H; let first = 0; while (first < n && y[first] <= y0) first++; const g = new Float64Array(n), d = new Float64Array(n); for (let w = first; w < n; w++) { const t = (y[w] - y0) / R; g[w] = t >= 1 ? (sh < 2 ? 1 : 0) : G[sh](t); d[w] = t >= 1 ? 0 : dG[sh](t) / R / 8e-5; }
      for (let k = 1.055; k < 1.72; k *= sh < 2 ? 1.013 : 1.018) {
        if (a + r > 1.02 && 1 + (k - 1) * (1 - a) / r < 1.07) continue; v.fill(0);
        for (let w = first; w < n; w++) { const s = (k - 1) * g[w]; if (s < 0.05) continue; const e = Math.round((k - 1) * d[w]); if (e < -FD || e > FD) { for (let i = 0; i < NL; i++) v[i] -= 0.3; continue; } const o = ((w * FS + Math.min(FS - 1, ((s - 0.05) / 0.003) | 0)) * FN + e + FD) * NL; for (let i = 0; i < NL; i++) v[i] += V[o + i]; }
        for (let i = 0; i < NL; i++) if (v[i] > 4) by[i].push({ v: v[i], i, y0, R, k, sh });
      }
    }
    by.forEach((all, i) => { all.sort((p, q) => q.v - p.v); let c = 0; for (const p of all) { if (c >= (i ? 10 : 26)) break; if (pick.some(o => o.sh === p.sh && Math.abs(o.y0 - p.y0) < 0.025 * H && Math.abs(o.R - p.R) < 0.12 * Math.max(o.R, p.R) && Math.abs(o.k - p.k) < 0.014)) continue; pick.push(p); c++; } });
    return inStep(tab, pick.map(p => ({ b: p, use: [LEAD[p.i]], v: 0 })), [[2, 1, 30], [4, 0.5, 16], [0, 0.25, 16], [-1, 0.12, 16]]);
  }
  /* Bring the windows into step: first pairs, then fours, then all (and with every pattern that shows), moving start, length and factor; the weaker ones drop out on the way. */
  function inStep(tab, left, stages) {
    const H = tab.H, val = (o, p, g) => { const t = shapeTrail(tab, p); let s = 0; for (const [q, m] of o.use) { const r = sum(tab, t, q, m, g); s += r.v / Math.sqrt(r.g || 1); } return s; }, STEP = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, -0.4, 0], [-1, 0.4, 0], [1, -0.8, 0], [-1, 0.8, 0], [0, 1, 1], [0, -1, -1]];
    for (const [g, z, keep] of stages) {
      for (const o of left) {
        if (g < 0) { const h = worthOf(tab, shapeTrail(tab, o.b)).hit.slice(0, 4); if (!h.length) { o.v = -1; continue; } o.use = h.map(x => [x.q, x.m]); } const G0 = Math.max(0, g); let bv = val(o, o.b, G0), dy = 0.012 * H * z, dR = 0.03 * H * z, dk = 0.008 * z;
        for (let it = 0; it < (g > 0 ? 4 : 6); it++) { for (let r = 0; r < 4; r++) { let moved = false; for (const [a, e, c] of STEP) { const q = { y0: o.b.y0 + a * dy, R: Math.max(0, o.b.R + e * dR), k: o.b.k + c * dk, sh: o.b.sh }; if (q.y0 < 0.01 * H || q.k < 1.04 || q.k > 1.9) continue; const s = val(o, q, G0); if (s > bv) { bv = s; o.b = q; moved = true; } } if (!moved) break; } dy /= 2; dR /= 2; dk /= 2; } o.v = bv;
      } if (left.length > keep) left = left.sort((p, q) => q.v - p.v).slice(0, keep);
    }
    return left.map(o => Object.assign({}, o.b, worthOf(tab, shapeTrail(tab, o.b)))).sort((p, q) => q.all - p.all);
  }
  /* The factor p.k is known, and roughly from which row on it holds. Does it fade in, and how? */
  function leadIns(tab, p) {
    const H = tab.H, from = p.y0 + (p.ramp || 0) / 2, use = worthOf(tab, trail(tab.y, wayOf({ y0: from, y1: p.y1, k: p.k }, H))).hit.slice(0, 3).map(h => [h.q, h.m]), all = [], pick = []; if (!use.length) use.push([1, 0]);
    for (let sh = 0; sh < 2; sh++) for (const r of [0.06, 0.09, 0.13, 0.18, 0.24, 0.31, 0.39, 0.48, 0.6]) for (let e = from - 0.04 * H; e < Math.min(0.96 * H, from + 0.3 * H); e += 0.015 * H) { const q = { y0: e - r * H, R: r * H, k: p.k, sh }; if (q.y0 < 0.02 * H) continue; const t = shapeTrail(tab, q); q.v = 0; for (const [a, b] of use) { const s = sum(tab, t, a, b, 3); q.v += s.v - s.g; } all.push(q); }
    all.sort((a, b) => b.v - a.v); for (const q of all) { if (pick.length >= 10) break; if (!pick.some(o => o.sh === q.sh && Math.abs(o.y0 - q.y0) < 0.03 * H && Math.abs(o.R - q.R) < 0.2 * q.R)) pick.push(q); }
    return inStep(tab, pick.map(b => ({ b, use, v: 0 })), [[3, 0.5, 6], [0, 0.25, 6], [-1, 0.12, 6]]);
  }
  function shapeTrail(tab, p) {
    const { n, y } = tab, s = new Float64Array(n).fill(1), d = new Float64Array(n), u = new Float64Array(n), R = Math.max(1e-6, p.R), e = p.y0 + R, g = G[p.sh], kE = after(p, p.k), f = v => v >= e ? kE : 1 + (p.k - 1) * g((v - p.y0) / R); let acc = 0, from = p.y0;
    for (let w = 0; w < n; w++) { const v = y[w]; if (v <= p.y0) { u[w] = v; continue; } s[w] = f(v); d[w] = v < e ? (p.k - 1) * dG[p.sh]((v - p.y0) / R) / R : 0; while (from < v - 1e-6) { let b = v; if (from < e) b = Math.min(b, e, from + (p.sh ? 24 : 1e9)); if (from >= e) acc += (b - from) / kE; else if (!p.sh) acc += seg(from, b, p.y0, e, 1, p.k); else acc += (b - from) * (1 / f(from + 1e-9) + 4 / f((from + b) / 2) + 1 / f(b - 1e-9)) / 6; from = b; } u[w] = p.y0 + acc; }
    return { s, d, u };
  }

  /* ------------------------------------------------------------ what is a way worth? */
  const worth = E => E > 1.5 ? E - 1 - Math.log(E) : 0, cost = (q, m, g) => (m && g < 0.2 ? 6 : 0) + (q === 1 ? (m === 0 ? 0 : m === 1 || m === 7 ? 1.5 : 2.5) : q === 0.5 ? (m ? 5 : 2) : m ? 7 : 4);
  /* The beat is no pure sine: in a file that was hardly compressed its overtones show as well, always weaker than itself. */
  const OVER = [2, 3, 4], overs = (tab, t, B, f) => { if (B > 40) for (const q of OVER) { const e = sum(tab, t, q, 0, 0); if (e.n > 1 && e.v < 0.5 * B) f(q, e.v); } };
  /* everything that adds up in step along it, one explanation per line */
  function worthOf(tab, t, group) {
    const n = tab.n, hit = [], kept = []; let all = 0, beat = 0, first = n - 1, last = 0, a = 1; for (let i = 0; i < n; i++) if (t.s[i] >= 1.04) { if (i < first) first = i; last = i; if (t.s[i] > a) a = t.s[i]; } const b = t.s[(first + last) >> 1] || a;   // its lines are told apart where the factor is largest, and in the middle
    for (const q of QS) for (let m = 0; m < 8; m++) { const e = sum(tab, t, q, m, group || 0); if (q === 1 && !m) beat = e.v / Math.max(1, e.g); if (e.n < 2) continue; const v = (group ? Math.max(0, e.v - e.g - 1.2 * Math.sqrt(e.g)) : worth(e.v)) - cost(q, m, tab.grid); if (v > 0) hit.push({ q, m, E: e.v, v, f: fold(q / a + m / 8), g: fold(q / b + m / 8) }); }
    if (!group) overs(tab, t, beat, (q, E) => { const v = worth(E) - 3; if (v > 0) hit.push({ q, m: 0, E, v, f: fold(q / a), g: fold(q / b) }); });
    hit.sort((p, q) => q.v - p.v); for (const h of hit) { if (kept.some(o => Math.abs(o.f - h.f) < 1.3 / L && Math.abs(o.g - h.g) < 1.3 / L)) continue; kept.push(h); all += h.v; }
    if (kept.length && !group) all -= 0.8 * Math.max(0, Math.log(kept[0].E / Math.max(1, beat)) - 0.7); return { all, hit: kept, beat };
  }
  const copy = w => ({ y0: w.y0, Y: w.Y.slice(), S: w.S.slice() }), top = w => Math.max(...w.S);
  /* a filter's factor runs smoothly, up and at most down again: every bend costs, and going back and forth costs more */
  const pieces = (n, H) => Math.max(2, Math.round(n / Math.max(200, H / 11)));
  const rough = (w, H) => { const S = w.S, n = S.length, m = Math.max(...S); let v = 0, t = 0; for (let i = 1; i < n; i++) { t += Math.abs(S[i] - S[i - 1]); if (i > 1) v += Math.abs((S[i] - S[i - 1]) / (w.Y[i] - w.Y[i - 1]) - (S[i - 1] - S[i - 2]) / (w.Y[i - 1] - w.Y[i - 2])); } return 0.6 * H * v + 250 * Math.max(0, t - (2 * m - S[0] - S[n - 1])); };
  function polish(tab, w0, stage) {
    let w = copy(w0), use; const H = tab.H, val = (w, g) => { const t = trail(tab.y, w); let v = 0; for (const [q, m] of use) { const r = sum(tab, t, q, m, g); v += g ? (r.v - r.g) / Math.sqrt(Math.max(1, r.g)) : r.v; } return v - 0.6 * rough(w, H); };
    for (const [g, z, turns] of [[1, 1, 2], [2, 0.6, 2], [4, 0.35, 2], [0, 0.18, 3]].slice(stage || 0)) {
      const h = worthOf(tab, trail(tab.y, w), g).hit.slice(0, 3); use = h.length ? h.map(x => [x.q, x.m]) : [[1, 0]]; let bv = val(w, g), ds = 0.012 * z, dy = 40 * z;
      const go = n => { if (n.y0 < 2 || n.y0 > 0.9 * H || n.S.some(s => s < 0.98 || s > 1.95)) return false; const v = val(n, g); if (v > bv + 1e-6) { bv = v; w = n; return true; } return false; };
      for (let it = 0; it < turns; it++) {
        for (let r = 0; r < 3; r++) { // the start; one knot; everything from a knot down; everything at once
          let moved = false; for (const e of [dy, -dy]) { const n = copy(w); n.y0 = n.Y[0] = n.y0 + e; if (n.Y[1] - n.y0 > 25) moved = go(n) || moved; }
          for (let i = w.S[0] === 1 ? 1 : 0; i < w.S.length; i++) for (const e of [ds, -ds]) { let n = copy(w); n.S[i] += e; moved = go(n) || moved; n = copy(w); for (let j = i; j < n.S.length; j++) n.S[j] += e; moved = go(n) || moved; }
          for (const e of [1 + 1.5 * ds, 1 - 1.5 * ds]) { const n = copy(w); n.S = n.S.map(s => 1 + (s - 1) * e); moved = go(n) || moved; } if (!moved) break;
        } ds /= 2.2; dy /= 2.2;
      }
    }
    Object.assign(w, worthOf(tab, trail(tab.y, w))); w.rough = rough(w, H); w.k = top(w); w.net = w.all - 0.5 * w.rough - Math.max(0, w.S.length - 3); return w;   // every knot buys a little agreement with plain noise
  }

  /* Straight pieces follow a rounded curve badly. Put a knot in the middle of every piece and keep them if that explains clearly more. */
  function refine(tab, w, stage) {
    for (let it = 0; it < 2; it++) {
      const n = { y0: w.y0, Y: [w.Y[0]], S: [w.S[0]] }; for (let i = 1; i < w.Y.length; i++) { if (w.Y[i] - w.Y[i - 1] > Math.max(110, tab.H / 24)) { n.Y.push((w.Y[i] + w.Y[i - 1]) / 2); n.S.push((w.S[i] + w.S[i - 1]) / 2); } n.Y.push(w.Y[i]); n.S.push(w.S[i]); } if (n.Y.length === w.Y.length) break;
      const q = polish(tab, n, stage); if (q.net < w.net + 5 + 0.03 * w.net) break; w = q;
    } return w;
  }

  /* ------------------------------------------------------------ which one to believe */
  const lr = P => { const c = Math.min(P, 10.7); return Math.exp(0.8 * c) / ((c + 1) * 9); };
  /* One loud line must not buy an unlikely story, so a line counts for a few points at most, and following it worse than
     another way does costs just as much. two: chance that the camera's two-pixel pattern shows, judged from the columns. */
  function rank(tab, ways, two) {
    const lines = [], n = tab.n, COPY = T._.COPY, path = (t, q, m) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = t.s[i] < 1.04 ? -1 : fold(q / t.s[i] + m / 8); return o; };
    // the same line: where both exist, they mostly run side by side
    const same = (a, b, r) => { let c = 0, k = 0; for (let i = 0; i < n; i++) if (a[i] >= 0 && b[i] >= 0) { c++; if (Math.abs(a[i] - b[i]) < r / L) k++; } return c > 1 && k >= 0.6 * c; }, lineOf = h => h.line === undefined ? h.line = lines.find(o => same(o.id, h.id, 1.4)) : h.line;
    for (const w of ways) { const t = w.t = trail(tab.y, w), put = (q, m, E) => w.P[q + "+" + m] = { q, m, E, id: path(t, q, m) }; w.P = {}; for (const q of QS) for (let m = 0; m < 8; m++) { const e = sum(tab, t, q, m, 0); if (e.n > 1) put(q, m, e.v); } if (w.P["1+0"]) overs(tab, t, w.P["1+0"].E, (q, E) => put(q, 0, E)); w.sums = Object.values(w.P); }
    for (const h of ways.flatMap(w => w.sums).filter(h => h.E > 11 && h.q <= 1).sort((p, q) => q.E - p.E)) if (!lines.some(o => same(o.id, h.id, 1.4))) lines.push({ id: h.id, E: h.E });
    for (const w of ways) {
      const seen = [], used = new Set(), look = (q, m) => { const h = w.P[q + "+" + m]; if (!h || seen.some(o => same(o, h.id, 1.2))) return null; seen.push(h.id); const l = lineOf(h); if (l && h.E > 0.25 * l.E) used.add(l); return h; };
      const b = look(1, 0), B = b ? b.E : null; let e = B == null ? -1.5 : B < 8 ? Math.log((w.k < 1.3 ? 0.02 : 0.1) + 0.9 * lr(B)) : Math.log(0.08 + 0.92 * lr(B)) + 0.45 * Math.max(0, Math.log((B + 1) / 15)), lead = b && B > 6 ? b : null; e -= 5 * Math.max(0, w.k - 1.55);
      for (const [q, p] of [[0.5, two], [0.125, 0.15], [0.25, 0.15], [0.375, 0.12], [0.625, 0.08], [0.75, 0.08], [0.875, 0.06]]) { const h = look(q, 0); if (!h) continue; e += Math.log(1 - p + p * lr(h.E)); if (h.E > 8 && (!lead || h.E > lead.E)) lead = h; }
      for (const q of OVER) { const h = look(q, 0); if (h && h.E > 8) e += q === 2 ? 0.7 : 2.2; }
      if (B != null && lead) e -= 0.55 * Math.max(0, Math.log(lead.E / Math.max(B, 1)) - 1);
      const g = Math.max(0.05, tab.grid); if (!lead) { let v = null; for (let m = 1; m < 8; m++) { const h = w.P["1+" + m]; if (h && h.E > 13 && (!v || h.E > v.E)) v = h; } if (v) { e += Math.log(30 * g * (v.m === 1 ? 0.45 : v.m === 2 ? 0.3 : v.m === 7 ? 0.1 : 0.04)); used.add(lineOf(v)); } }
      else { const nu = lead.q / Math.max(...w.t.s), up = nu >= Math.round(nu), f = fold(nu), C = (tab.film ? T._.FILM : COPY)[f < 0.107 ? 0 : f < 0.23 ? 1 : 2]; for (let m = 1; m < 8; m++) { const h = look(lead.q, m); if (!h) continue; const c = C[(up ? 8 - m : m) - 1], r = h.E / lead.E; if (h.E <= 8) { const p = g * (1 - c[0]) * Math.min(1, lead.E / (tab.film ? 400 : 80)); e += Math.log(1 - p + p * lr(h.E)); } else e += Math.log(30 * g * c[r < 0.4 ? 1 : r <= 1 ? 2 : r < 2.5 ? 3 : 4]); } }
      for (const l of lines) { let m = 0; if (used.has(l)) for (const h of w.sums) if (h.E > m && lineOf(h) === l) m = h.E; e -= Math.max(0, used.has(l) ? Math.min(5, 0.35 * (l.E - m)) : Math.min(4, 0.8 + 0.5 * Math.log(l.E / 13))); }
      w.score = e - 0.6 * w.rough + 0.1 * Math.min(w.net, 400);
    }
    for (const w of ways) { delete w.P; delete w.t; delete w.sums; } return ways.sort((p, q) => q.score - p.score);
  }

  /* rows of the picture that the way puts at the same original row, as a share of the height: how different are two answers? */
  function apart(a, b, H) { const y = Float64Array.from({ length: 65 }, (v, i) => (i + 0.5) * H / 65), p = trail(y, a).u, q = trail(y, b).u; let m = 0; for (let i = 0; i < 65; i++) m = Math.max(m, Math.abs(p[i] - q[i])); return m / H; }
  /* How much of a line that the search for steady lines has found does a way account for? 1: all of it. */
  function explains(z, H, l, w) {
    const y = Float64Array.from({ length: H }, (v, i) => i), t = trail(y, w), p0 = along(z, l.a, l.b, i => l.f * i).p, e = t.s[Math.min(H - 1, l.b - 1 - Math.round((l.b - l.a) / 4))]; let best = 0;
    for (const q of QS) for (let m = 0; m < 8; m++) if (Math.abs(fold(q / e + m / 8) - l.f) < 6 / (l.b - l.a) + 0.004) best = Math.max(best, along(z, l.a, l.b, i => (q * t.u[i] + m * i / 8) % 1).p); return best / Math.max(1, p0);
  }
  /* the clean cut that comes closest; how far off it is at most, as a share of the height; the most that any clean cut near it can account for */
  function cutOf(w, H) { const m = (w.y0 + H) / 2, u = trail([m, H], w).u, k = (H - m) / (u[1] - u[0]); return { y0: k > 1.005 ? Math.max(0, Math.min(H - 60, (u[1] - H / k) / (1 - 1 / k))) : w.y0, k }; }
  const bent = (w, H) => apart(w, wayOf(cutOf(w, H), H), H);
  function steadyNet(tab, w) {
    const H = tab.H, val = c => c.k < 1.03 || c.y0 < 0 || c.y0 > H - 60 ? -9 : worthOf(tab, trail(tab.y, wayOf(c, H))).all; let b = cutOf(w, H), v = val(b); { const k = w.S[w.S.length - 1], c = { y0: b.y0, k }, q = val(c); if (q > v) { v = q; b = c; } }
    for (let dy = 0.02 * H, dk = 0.008; dk > 0.0002; dy /= 2, dk /= 2) for (let g = 0; g < 3; g++) { let moved = false; for (const [a, e] of [[dy, 0], [-dy, 0], [0, dk], [0, -dk], [dy, dk], [-dy, -dk]]) { const c = { y0: b.y0 + a, k: b.k + e }, q = val(c); if (q > v) { v = q; b = c; moved = true; } } if (!moved) break; } return v;
  }
  /* R, C: the series of the rows and of the columns, more: ways that others have proposed, known: a factor that is certain below some row.
     → the most believable ways first */
  T.bend = function (R, C, two, more, known, film) {
    const H = R.n; if (H < 640) return null; FILM = film ? 1 : 0; const z = whiten(R.z, spectrum(R.z, 0, H)); quiet(z, C); const tab = table(z), Sp = spectrum(R.plain, 0, H); tab.film = film; tab.grid = Math.min(1, Math.max(at(Sp, 1 / 8, 1), at(Sp, 2 / 8, 1), at(Sp, 3 / 8, 1)) / 60);   // a file that never was a JPEG has no block grid, and then lines have no copies
    const cand = walks(tab).flatMap(r => [knots(tab, r, false), knots(tab, r, true)]); for (const p of shapes(tab).slice(0, 10).concat(known ? leadIns(tab, known) : [])) cand.push(Object.assign(fromShape(p, H), { stage: 2 })); for (const w of more || []) cand.push(Object.assign(copy(w), { stage: 3 }));
    if (!cand.length) return { strong: 0, ways: [], tab }; let ways = cand.map(c => polish(tab, c, c.stage)).sort((p, q) => q.net - p.net), strong = ways[0].net; const done = []; if (!(strong > 0)) return { strong: 0, ways: [], tab };
    ways = ways.map(w => { if (done.length >= 8 || w.net < 0.35 * strong || done.some(q => apart(q, w, H) < 0.001)) return w; done.push(w); return refine(tab, w, 1); }); strong = Math.max(...ways.map(w => w.net));
    const list = rank(tab, ways.filter(w => w.net > 0.35 * strong), two); for (const w of list) w.bent = bent(w, H); return { strong, ways: list, tab };
  };

  /* ------------------------------------------------------------ and the search for one steady factor */
  /* The same way back in the simplest words that fit: a clean cut (unless it was seen to grow), a straight fade, or else a curve. */
  function plain(w, H, grown) {
    const goal = { y0: w.y0, Y: w.Y, S: w.S }, k0 = top(w), r = v => Math.round(v * 1e4) / 1e4, at = Array.from({ length: 64 }, (v, i) => (i + 1) * H / 64), u = trail(at, goal).u, far = p => { let m = 0; for (let i = 0; i < 64; i++) m = Math.max(m, Math.abs(AF.unmapY(at[i], p) - u[i])); return m / H; }; let best = null;
    const fit = (y0, R) => { if (y0 < 0 || R < 0 || y0 + R > H || y0 > H - 40) return false; let a = 0.9, b = 2.6; for (let i = 0; i < 22; i++) { const k = (a + b) / 2; if (AF.unmapY(H, { y0, y1: H, k, ramp: R }) > u[63]) a = k; else b = k; } const p = { y0, y1: H, k: (a + b) / 2, ramp: R }, v = far(p); if (best && v >= best.v) return false; best = { v, p }; return true; };
    const climb = (d, fade) => { for (; d > 0.5; d /= 2) for (let g = 0; g < 12; g++) { const { y0, ramp } = best.p; let moved = false; for (const [a, b] of fade ? [[d, 0], [-d, 0], [0, d], [0, -d], [d, -2 * d], [-d, 2 * d]] : [[d, 0], [-d, 0]]) moved = fit(y0 + a, fade ? ramp + b : 0) || moved; if (!moved) break; } };
    let e = w.y0; const lim = 1 + 0.96 * (k0 - 1); while (e < H && factor(w, e) < lim) e += 2;
    if (!grown) { fit(Math.min(H - 60, (w.y0 + e) / 2), 0); climb(H / 40, false); if (best.v < 0.003) return best.p; best = null; } fit(w.y0, Math.max(0, e - w.y0)); if (best) { climb(H / 30, true); if (best.v < 0.003 && best.p.ramp > 0.02 * H) return best.p; }
    let n = w.S.length; while (n > 2 && w.S[n - 1] < 1.01 && w.S[n - 2] < 1.01) n--; const Y = w.Y.slice(0, n).map(Math.round); if (w.S[n - 1] < 1 + 0.75 * (k0 - 1)) e = w.Y[w.S.indexOf(k0)]; return { y0: Y[0], y1: Y[n - 1], k: k0, ramp: Math.min(e, Y[n - 1]) - Y[0], curve: Y.map((y, i) => [y, r(w.S[i])]) };
  }
  /* Is it proof enough? Untouched photos reach 50 points now and then, but in none of 2400 tests with all this together.
     Enlarging hits all columns of a row alike and leaves the brightness alone; cloth, water or a fence whose stripes change
     their distance do not. */
  function proven(R, tab, w) {
    const y = Float64Array.from({ length: R.n }, (v, i) => i), t = trail(y, w), h = w.hit.reduce((p, q) => q.E > p.E ? q : p); let a = 0, b = R.n - 1; while (a < b - 200 && t.s[a] < 1.04) a++; while (b > a + 200 && t.s[b] < 1.04) b--;
    const v = T._.vet(R, i => (h.q * t.u[i] + h.m * i / 8) % 1, a, b); return w.k > 1.045 && v.coherence > 0.5 && v.strips >= 0.5 && v.light < Math.max(4, 0.2 * h.E) && (w.net > 60 || (w.net > 38 && h.E > 25 && v.coherence > 0.75 && v.strips >= 0.7));
  }
  /* o: what the search for one steady factor says. It stays the answer for clean cuts, which it reads to a hair. A way followed
     here takes over where it accounts for clearly more, and where nothing steady was found but the factor is seen to change
     from row to row. Limits found on 1000 pictures of known treatment. */
  T.bend.join = function (o, acc, R, C, two) {
    const H = R.n; if (H < 640) return o; const found = o.found && o.clear, tips = [], most = q => Math.max(0, ...q.map(x => x.net)), clearly = (v, x) => v - x > 6 + 0.05 * v;
    if (o.found || o.whole) { const y0 = o.found ? o.y0 + (o.ramp || 0) / 2 : 4, y1 = o.found ? o.y1 : H; if (o.ramp) tips.push(wayOf(o, H)); tips.push(wayOf({ y0, y1, k: o.k }, H)); for (const q of (o.ranked || []).slice(1, 4)) tips.push(wayOf({ y0, y1, k: q.s }, H)); }
    const { ways, tab } = T.bend(R, C, two, tips, found && o, acc.film), old = found && wayOf(o, H), own = found && worthOf(tab, trail(tab.y, old)).all, white = () => R.w || (R.w = whiten(R.z, spectrum(R.z, 0, H)));
    const answer = (w, sure) => {
      const rest = ways.filter(q => apart(q, w, H) > 0.012), grown = q => clearly(q.net, steadyNet(tab, q)), p = plain(w, H, grown(w)), q = Object.assign({}, o, p, { found: true, whole: null, clear: true, margin: rest.length ? w.score - rest[0].score : 30, power: w.net, followed: true, above: null, below: null }); q.sure = !!sure || (q.margin > 6 && w.net > 45 && w.score > 3);
      q.ranked = [{ s: p.k, e: w.score, p }]; if (rest.length) { const n = plain(rest[0], H, grown(rest[0])); q.ranked.push({ s: n.k, e: rest[0].score, p: n }); }
      // seeing the factor grow from row to row proves that it starts part-way down; a clean cut still has to show that the rows above could have carried a beat
      const qs = w.hit.filter(h => !h.m && h.q <= 1).slice(0, 3).map(h => h.q); q.back = grown(w) ? { lo: p.y0, sum: 99 } : T._.backing(acc.row, R, p.k, qs.length ? qs : [1], { y0: p.y0 + p.ramp / 2, ramp: 0, y1: p.y1 }, white()); q.blind = q.back.sum < 3; return q;
    };
    // the steady factor stands; but does it fade in where a clean cut was seen?
    const keep = () => {
      if (!found) return o; const mine = Math.max(own, most(ways.filter(q => apart(q, old, H) < 0.005))), w = ways.filter(q => Math.abs(q.k / o.k - 1) < 0.015 && apart(q, old, H) > 0.012).sort((p, q) => q.net - p.net)[0];
      if (w && mine > 6 && w.net - mine > 8 && w.net - steadyNet(tab, w) > 9) return answer(w, o.sure); if (w && mine > 6 && w.net - mine > 2) o.vague = true;
      if (o.ramp && clearly(own, steadyNet(tab, old))) { o.blind = false; o.back.lo = o.y0; } return o;
    };
    const w = ways.find(q => q.net > 34 && q.y0 > 0.07 * H); if (!w || !clearly(w.net, steadyNet(tab, w)) || !proven(R, tab, w)) return keep();       // nothing, or one factor all the way: the other search reads that better
    if (found) {
      if (apart(w, old, H) < 0.01) return clearly(w.net, own) ? answer(w, o.sure) : keep();
      const kin = ways.filter(q => apart(q, old, H) < 0.01); let lost = 0; for (const l of o.lines.slice(0, 4)) if (l.p > 28) lost += l.p * (1 - Math.min(1, explains(white(), H, l, w) / 0.8));
      return clearly(w.net, Math.max(own, most(kin))) && w.score - Math.max(-99, ...kin.map(q => q.score)) > 2 && lost < w.net - 20 ? answer(w) : keep();
    }
    if ((o.whole && w.net - most(ways.filter(q => q.bent < 0.004)) < 12 + 0.1 * w.net) || trail([H], w).u[0] > 0.988 * H) return o;
    return answer(w);
  };
  T.bend.trail = trail; T.bend.factor = factor; T.bend.apart = apart; T.bend.explains = explains; T.bend.sum = sum; T.bend._ = { leadIns, wayOf, steadyNet, proven, refine, table, quiet, walks, shapes, polish, worthOf, rank, knots, fromShape, plain };

  if (typeof module !== "undefined" && module.exports) module.exports = AF;
})(typeof globalThis !== "undefined" ? globalThis : this);
