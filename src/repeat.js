/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* Ruler 3: things that repeat evenly from top to bottom (bricks, tiles, blinds, steps, railings).
   No DOM.

   Evenly spaced things keep their spacing across a stretch only if there is none. For every narrow
   column of the picture we make a map: at each row, how well does a regular pattern of each spacing
   explain what is there? A proposed stretch then predicts one path through that map: the spacing
   above the start, growing by the factor below it. The better the path is lit up, the better the
   proposal. A camera that looks up or down also changes the spacing, smoothly and everywhere, so
   that is allowed for on both sides of the comparison before anything is called a stretch. */
(function (root) {
  "use strict";
  const AF = root.AF || (root.AF = {});
  const R = AF.repeat = {};
  const SIDE = 1200, PER = 12, TAU = 2 * Math.PI, LO = 0.3;         // working size; spacings per octave

  function downscale(g, w, h, side) {
    const s = Math.max(1, Math.max(w, h) / side); if (s === 1) return { g, w, h, s };
    const W = Math.floor(w / s), H = Math.floor(h / s), o = new Float32Array(W * H), tmp = new Float32Array(W * h), xs = [];
    for (let x = 0; x < W; x++) { const a = x * s, b = Math.min(w, (x + 1) * s), q = []; for (let i = Math.floor(a); i < Math.min(w, Math.ceil(b)); i++) q.push(i, (Math.min(b, i + 1) - Math.max(a, i)) / (b - a)); xs.push(q); }
    for (let y = 0; y < h; y++) { const r = y * w, t = y * W; for (let x = 0; x < W; x++) { const q = xs[x]; let v = 0; for (let j = 0; j < q.length; j += 2) v += g[r + q[j]] * q[j + 1]; tmp[t + x] = v; } }
    for (let y = 0; y < H; y++) { const a = y * s, b = Math.min(h, (y + 1) * s), t = y * W; for (let i = Math.floor(a); i < Math.min(h, Math.ceil(b)); i++) { const q = (Math.min(b, i + 1) - Math.max(a, i)) / (b - a), r = i * W; for (let x = 0; x < W; x++) o[t + x] += q * tmp[r + x]; } }
    return { g: o, w: W, h: H, s };
  }

  /* How much of the local ups and downs of v is a regular pattern of spacing 1/f? 0..1 per row and f.
     Thin joints between bricks make sharp marks, so the second and third overtone count as well. */
  function patternMap(v, H, fs, ys) {
    const M = new Float32Array(fs.length * ys.length), dec = {};
    fs.forEach((f, m) => {
      const d = Math.max(1, Math.floor(1 / f / 13)); let u = dec[d];
      if (!u) { const n = Math.floor(H / d); u = dec[d] = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < d; j++) s += v[i * d + j]; u[i] = s / d; } }
      const n = u.length, sig = 1.35 / (f * d), r = Math.ceil(2.3 * sig), L = 2 * r + 1, g = new Float32Array(L), T = []; const hs = [1, 2, 3].filter(h => h * f * d < 0.45);
      for (let i = -r; i <= r; i++) g[i + r] = Math.exp(-i * i / (2 * sig * sig)); for (const h of hs) { const c = new Float32Array(L), s = new Float32Array(L); for (let i = -r; i <= r; i++) { c[i + r] = Math.cos(TAU * h * f * d * i); s[i + r] = Math.sin(TAU * h * f * d * i); } T.push([c, s]); }
      for (let t = 0; t < ys.length; t++) {
        const o = Math.round((ys[t] - (d - 1) / 2) / d), a = Math.max(0, o - r), b = Math.min(n - 1, o + r), k = r - o; let w = 0, mu = 0;
        for (let i = a; i <= b; i++) { const q = g[i + k]; w += q; mu += q * u[i]; } if (w < 1.6 * sig) continue; mu /= w;
        let e = 0; for (let i = a; i <= b; i++) { const x = u[i] - mu; e += g[i + k] * x * x; } if (e < 0.05 * w) continue;
        let sum = 0, one = 0; for (let h = 0; h < T.length; h++) { const c = T[h][0], s = T[h][1]; let re = 0, im = 0; for (let i = a; i <= b; i++) { const j = i + k, q = g[j] * (u[i] - mu); re += q * c[j]; im += q * s[j]; } const p = 2 * (re * re + im * im) / (w * e); if (!h) one = p; sum += p; }
        M[m * ys.length + t] = one > 0.09 ? Math.min(1, sum) : 0;
      }
    });
    return M;
  }

  /* g: grey picture → columns with their pattern maps. */
  R.find = function (g, w, h, opt) {
    const d = downscale(g, w, h, (opt && opt.side) || SIDE), W = d.w, H = d.h, n = Math.max(12, Math.min(40, Math.round(W / 26))), sw = W / n;
    const fs = [], fmax = 1 / 6.2, fmin = 8 / H; for (let f = fmin; f <= fmax; f *= Math.pow(2, 1 / PER)) fs.push(f);
    const ys = [], dy = Math.max(4, H / 200); for (let y = dy / 2; y < H; y += dy) ys.push(y);
    const F = { w: W, h: H, scale: d.s, fs, ys, dy, cols: [], grid: [8, 16, 32].map(b => d.s / b) };
    for (let c = 0; c < n; c++) {
      const xa = Math.round(c * sw), xb = Math.round((c + 1) * sw), v = new Float32Array(H); for (let y = 0; y < H; y++) { let s = 0; for (let x = xa; x < xb; x++) s += d.g[y * W + x]; v[y] = s / (xb - xa); }
      F.cols.push({ x0: xa, x1: xb, v, M: patternMap(v, H, fs, ys) });
    }
    return F;
  };

  /* -------------------------------------------------- how much of the picture does a proposal explain */
  /* log2 of the local stretch at every sampled row, for stretch p and camera tilt c */
  function shiftOf(F, p, c) { const o = new Float32Array(F.ys.length); for (let t = 0; t < o.length; t++) { const y = F.ys[t]; o[t] = PER * (Math.log2(p ? AF.scaleAt(y, p) : 1) - 2 * Math.log2(Math.max(0.2, 1 / (1 + c * (y - F.h / 2))))); } return o; }
  /* Periods explained in one column along the path that starts from spacing number m0 (fractional). */
  function pathSum(F, col, m0, sh, hop) {
    const nT = F.ys.length, nF = F.fs.length, M = col.M; let s = 0; hop = hop || 1;
    for (let t = 0; t < nT; t += hop) { const m = m0 - sh[t]; if (m < 0 || m >= nF - 1) continue; const i = m | 0, u = m - i, v = M[i * nT + t] * (1 - u) + M[(i + 1) * nT + t] * u; if (v > LO) s += Math.min(1, (v - LO) / 0.3) * F.w8[i]; }
    return s * hop;
  }
  function prepare(F) {
    if (F.ready) return; F.ready = true; const nT = F.ys.length, nF = F.fs.length; F.w8 = Float32Array.from(F.fs, f => f * F.dy);
    // the codec's own block grid is a regular pattern too: blank it out
    for (const col of F.cols) for (let m = 0; m < nF; m++) if (F.grid.some(b => Math.abs(F.fs[m] / b - 1) < 0.035)) for (let t = 0; t < nT; t++) col.M[m * nT + t] = 0;
    const tilts = [0]; for (const g of [0.05, 0.1, 0.15, 0.2, 0.26, 0.32, 0.38, 0.44]) for (const s of [1, -1]) tilts.push(s * g / F.h); F.tilts = tilts; F.plain = tilts.map(c => shiftOf(F, null, c));
    for (const col of F.cols) {
      // for every camera tilt: the spacings that explain most of this column without any stretch, over all rows and over the upper rows
      col.tries = []; col.best = []; const S = [];
      F.plain.forEach((sh, ti) => {
        const all = new Float32Array(2 * nF), up = new Float32Array(2 * nF); let top = 0;
        for (let q = 0; q < 2 * nF; q++) { const m0 = q / 2; let s = 0, u = 0; for (let t = 0; t < nT; t++) { const m = m0 - sh[t]; if (m < 0 || m >= nF - 1) continue; const i = m | 0, z = m - i, v = col.M[i * nT + t] * (1 - z) + col.M[(i + 1) * nT + t] * z; if (v > LO) { const e = Math.min(1, (v - LO) / 0.3) * F.w8[i]; s += e; if (F.ys[t] < 0.55 * F.h) u += e; } } all[q] = s; up[q] = u; if (s > top) top = s; }
        const pk = a => { const o = []; for (let q = 1; q < 2 * nF - 1; q++) if (a[q] >= a[q - 1] && a[q] > a[q + 1] && a[q] > 1.2) o.push([a[q], q / 2]); return o.sort((p, q) => q[0] - p[0]).slice(0, 3).map(q => q[1]); };
        col.best.push(top); S.push(Array.from(new Set(pk(all).concat(pk(up)))));
      });
      col.tries = S;
    }
    F.use = F.cols.filter(c => Math.max(...c.best) > 2.5);
  }
  function weighAt(F, p, ti, detail, quick) {
    const sh = shiftOf(F, p, F.tilts[ti]); let v = 0, yes = 0, no = 0; const each = detail ? [] : null;
    const lift = PER * Math.log2(p.k); for (const col of quick ? F.few : F.use) { let b = 0, bm = 0; // a pattern that only exists below the start has the enlarged spacing already
      for (const m of col.tries[ti]) for (const e of [0, 0.5, -0.5, lift, lift + 0.5, lift - 0.5]) { const s = pathSum(F, col, m + e, sh, quick ? 3 : 1); if (s > b) { b = s; bm = m + e; } } const d = b - (quick ? col.refQ : col.ref); v += Math.max(-8, Math.min(8, d)); if (d > 1.5) yes++; else if (d < -1.5) no++; if (each) each.push({ col, gain: d, m: bm, s: b }); }
    return { v, yes, no, each };
  }

  /* The map only says roughly where. The pattern's beat does it exactly: count along the original
     rows, and all marks from top to bottom must fall on the same beat. Improves p in place, and
     measures how well the marks keep the beat with this stretch (p.on) and at best without any,
     whatever the camera tilt (p.off). */
  const COS = new Float32Array(4096); for (let i = 0; i < 4096; i++) COS[i] = Math.cos(TAU * i / 4096);
  const flat = (y, H, c) => { const u = y - H / 2; return u / Math.max(0.2, 1 + c * u) + H / 2; };
  function refine(F, p, cols) {
    const H = F.h, c0 = F.tilts[p.ti], S = []; p.on = p.off = 0;
    for (const e of cols) {
      const sh = shiftOf(F, p, c0), nT = F.ys.length, lit = []; for (let t = 0; t < nT; t++) { const m = Math.round(e.m - sh[t]); if (m >= 0 && m < F.fs.length && e.col.M[m * nT + t] > LO) lit.push(t); } if (lit.length < 8) continue;
      const f = F.fs[0] * Math.pow(2, e.m / PER), P = 1 / f, ya = Math.max(0, Math.round(F.ys[lit[0]] - P)), yb = Math.min(H, Math.round(F.ys[lit[lit.length - 1]] + P)), d = Math.max(1, Math.floor(P / 6)), v = e.col.v, r = Math.round(1.2 * P * Math.max(1, p.k)), cum = new Float64Array(H + 1), cu2 = new Float64Array(H + 1); for (let y = 0; y < H; y++) { cum[y + 1] = cum[y] + v[y]; cu2[y + 1] = cu2[y] + v[y] * v[y]; }
      const Y = [], Z = []; for (let y = ya; y + d <= yb; y += d) { const o = y + (d - 1) / 2, a = Math.max(0, Math.round(o) - r), b = Math.min(H, Math.round(o) + r), mu = (cum[b] - cum[a]) / (b - a), sd = Math.sqrt(Math.max(1e-3, (cu2[b] - cu2[a]) / (b - a) - mu * mu)); Y.push(o); Z.push(Math.max(-2, Math.min(2, ((cum[y + d] - cum[y]) / d - mu) / (sd + 0.6)))); }
      S.push({ Y, Z, f, n: Y.length, span: yb - ya, ya, yb, col: e.col });
    }
    if (!S.length) return;
    const beat = (s, U, f) => { let re = 0, im = 0; const Z = s.Z, n = s.n, q = f * 4096; for (let j = 0; j < n; j++) { const i = Math.floor(U[j] * q) & 4095; re += Z[j] * COS[i]; im += Z[j] * COS[(i + 3072) & 4095]; } return (re * re + im * im) / n; };
    const J = (q, c, each) => { let v = 0; for (const s of S) { const U = s.Y.map(y => flat(AF.unmapY(y, q), H, c)), w = 0.3 / s.span; let b = 0; for (let i = -5; i <= 5; i++) b = Math.max(b, beat(s, U, s.f + i * w)); v += b; if (each) each.push(b); } return v; };
    let b = { y0: p.y0, k: p.k, ramp: p.ramp, y1: H, kx: 1 }, bc = c0, bv = J(b, bc); const P = 1 / S[0].f;
    const go = (y0, k, ramp, c) => { if (k < 1.03 || k > 2.15 || ramp < 0 || y0 < 0.03 * H || y0 + ramp > 0.97 * H || Math.abs(c) > 0.5 / H) return false; const q = { y0, k, ramp, y1: H, kx: 1 }, v = J(q, c); if (v > bv * 1.0005) { b = q; bc = c; bv = v; return true; } return false; };
    const climb = (dy, dk, dr, dc, n) => { for (let it = 0; it < n; it++) { for (let g = 0; g < 5; g++) { let moved = false; for (const [a, e, r, t] of [[dy, 0, 0, 0], [-dy, 0, 0, 0], [0, dk, 0, 0], [0, -dk, 0, 0], [dy, dk, 0, 0], [-dy, -dk, 0, 0], [dy, -dk, 0, 0], [-dy, dk, 0, 0]].concat(dr ? [[0, 0, dr, 0], [0, 0, -dr, 0], [dy, 0, -2 * dy, 0], [-dy, 0, 2 * dy, 0]] : [], dc ? [[0, 0, 0, dc], [0, 0, 0, -dc], [0, dk, 0, -dc], [0, -dk, 0, dc]] : [])) moved = go(b.y0 + a, b.k + e, Math.max(0, b.ramp + r), bc + t) || moved; if (!moved) break; } dy /= 2; dk /= 2; dr /= 2; dc /= 2; } };
    // shifting the start by one such swing makes the marks fall on the beat again, one mark further on
    const swing = Math.min(P / (1 - 1 / p.k), 0.1 * H), y00 = p.y0; for (const dy of [-1.5, -1.25, -1, -0.75, -0.5, -0.25, 0.25, 0.5, 0.75, 1, 1.25, 1.5]) for (const dk of [-0.04, -0.02, 0, 0.02, 0.04]) go(y00 + dy * swing, p.k * (1 + dk), p.ramp, bc); if (p.ramp > 0) for (const y of [0.2, 0.35, 0.5, 0.65, 0.8]) go(y00 + y * p.ramp, p.k, 0, bc);
    climb(swing / 5, 0.012, 0.04 * H, 0.02 / H, 6);
    for (const dy of [-1, 1]) go(b.y0 + dy * P / (1 - 1 / b.k), b.k, b.ramp, bc); climb(swing / 12, 0.004, 0.01 * H, 0.005 / H, 4);
    // a camera tilt and a stretch can stand in for each other to some extent: try other tilts with the factor that suits them
    const tops = [{ q: b, c: bc, v: bv }], base = b, tilts = [-0.3, -0.18, 0, 0.18, 0.3].filter(t => Math.abs(t / H - bc) > 0.07 / H);
    for (const t of tilts) { bv = -1; bc = t / H; for (let k = 1.06; k < 1.95; k *= 1.035) go(base.y0, k, base.ramp, t / H); if (bv < 0.6 * tops[0].v) continue; for (const dy of [-0.5, 0.5]) go(b.y0 + dy * P / (1 - 1 / b.k), b.k, b.ramp, bc); climb(swing / 5, 0.015, 0.04 * H, 0.02 / H, 5); tops.push({ q: b, c: bc, v: bv }); }
    tops.sort((x, y) => y.v - x.v); b = tops[0].q; bc = tops[0].c; bv = tops[0].v; const alt = tops.find(x => Math.abs(x.q.k / b.k - 1) > 0.05 && x.v > 0.96 * bv); p.alt = alt ? alt.q.k : 0;
    // a short fade that explains no more than a clean cut is a clean cut
    if (b.ramp > 0) { const keep = b, kc = bc, kv = bv; bv = -1; for (let y = keep.y0; y <= keep.y0 + keep.ramp; y += Math.max(2, keep.ramp / 16)) go(y, keep.k, 0, kc); climb(0.01 * H, 0.01, 0, 0.01 / H, 6); if (kv > 1.05 * bv) { b = keep; bc = kc; bv = kv; } }
    // and the other way round: does a gradual start keep the beat clearly better?
    else { const keep = b, kc = bc, kv = bv; let q = null; for (const r of [0.1, 0.2, 0.32]) for (const e of [0.35, 0.65]) for (const dk of [1, 1.06, 1.14]) { bv = -1; go(Math.max(0.04 * H, keep.y0 - e * r * H), Math.min(2.1, keep.k * dk), r * H, kc); if (bv > 0 && (!q || bv > q.v)) q = { b, v: bv }; } if (q) { b = q.b; bc = kc; bv = q.v; climb(0.03 * H, 0.02, 0.06 * H, 0.01 / H, 6); } if (!q || bv < 1.05 * kv) { b = keep; bc = kc; bv = kv; } }
    // Has the factor stopped growing where the pattern ends? If one that keeps growing to the very end keeps the beat
    // nearly as well, then what was read is only the least it can be.
    const ends = S.map(s => s.yb).sort((x, y) => x - y), low = ends[Math.floor(0.6 * ends.length)]; p.low = low; p.open = false; p.grow = 0;
    if (low - b.y0 > 0.02 * H) {
      const mean = (low - b.y0) / (AF.unmapY(low, b) - b.y0), tryIt = (y0, a) => { if (y0 < 0.03 * H || y0 > low - 0.05 * H || a <= 0) return; const v = J({ y0, k: 1 + a * (H - y0), ramp: H - y0, y1: H, kx: 1 }, bc); if (!g || v > g.v) g = { y0, a, v }; }; let g = null;
      for (const e of [-0.5, -0.35, -0.2, -0.1, 0, 0.1, 0.2]) for (const m of [0.8, 0.9, 1, 1.1, 1.25, 1.45]) { const y0 = b.y0 + e * (low - b.y0); tryIt(y0, 2 * (mean - 1) * m / (low - y0)); }
      for (let d = 1; g && d > 0.2; d /= 2) { const o = g; for (const e of [-1, 0, 1]) for (const m of [-1, 0, 1]) tryIt(o.y0 + e * d * 0.012 * H, o.a * (1 + 0.05 * m * d)); }
      if (g) { p.grow = g.v / bv; p.open = p.grow > 0.99; }
    }
    // and now without any stretch, for every camera tilt and every spacing
    let off = 0, oc = 0; const N = (c, wide) => { let v = 0; for (const s of S) { const U = s.Y.map(y => flat(y, H, c)), w = 0.35 / s.span; let e = 0; const lo = wide ? 0.55 * s.f : s.g - 4 * w, hi = wide ? 1.35 * s.f : s.g + 4 * w; let g = s.f; for (let f = lo; f <= hi; f += w) { const q = beat(s, U, f); if (q > e) { e = q; g = f; } } if (wide) s.t = g; else { s.g = g; s.e = e; } v += e; } return v; };
    for (let i = -10; i <= 10; i++) { const c = 0.045 * i / H, v = N(c, true); if (v > off) { off = v; oc = c; for (const s of S) s.g0 = s.t; } } for (const s of S) s.g = s.g0; for (let d = 0.02 / H; d > 0.001 / H; d /= 2) for (const e of [-d, d]) { const keep = S.map(s => s.g), v = N(oc + e, false); if (v > off) { off = v; oc += e; } else S.forEach((s, i) => { s.g = keep[i]; }); }
    // column by column: how many keep the beat better with the stretch, how many without
    const A = [], B = []; J(b, bc, A); N(oc, false); for (const s of S) B.push(s.e); p.wins = A.filter((v, i) => v > 1.12 * B[i]).length; p.loses = A.filter((v, i) => B[i] > 1.12 * v).length;
    let all = 0, marks = 0; for (const s of S) { for (const z of s.Z) all += z * z / 2; marks += s.span * s.f; } // where the marks fall, for drawing: a few columns spread over the picture
    p.show = []; S.map((s, i) => [A[i], s]).sort((x, y) => y[0] - x[0]).forEach(([, s]) => {
      if (p.show.length >= 5 || p.show.some(o => Math.abs(o.x0 - s.col.x0) < F.w / 9)) return; const at = y => flat(AF.unmapY(y, b), H, bc), U = s.Y.map(at); let e = -1, f = s.f; for (let i = -10; i <= 10; i++) { const g = s.f + i * 0.15 / s.span, v = beat(s, U, g); if (v > e) { e = v; f = g; } }
      const bin = new Float64Array(16), cnt = new Float64Array(16); U.forEach((u, j) => { const q = Math.floor((u * f - Math.floor(u * f)) * 16) & 15; bin[q] += s.Z[j]; cnt[q]++; }); let m = 0; for (let q = 0; q < 16; q++) { bin[q] /= cnt[q] || 1; if (Math.abs(bin[q]) > Math.abs(bin[m])) m = q; }
      const ys = []; let last = null; for (let y = s.ya; y <= s.yb; y += 0.5) { const n = Math.floor(at(y) * f - (m + 0.5) / 16); if (last !== null && n !== last) ys.push(y); last = n; } p.show.push({ x0: s.col.x0, x1: s.col.x1, ys });
    });
    p.on = bv; p.lock = bv / all; p.marks = marks / S.length; p.off = off; p.offTilt = oc; p.y0 = b.y0; p.k = b.k; p.ramp = b.ramp; p.c = bc;
  }

  /* → the stretch that explains the regular patterns best, and how much better than none */
  R.solve = function (F) {
    prepare(F); const H = F.h, out = { found: false, v: 0, yes: 0, no: 0, cols: F.use.length }; if (F.use.length < 3) return out;
    // best camera tilt without any stretch: the bar a stretch has to beat
    let t0 = 0, best0 = -1; F.tilts.forEach((c, i) => { let s = 0; for (const col of F.use) s += col.best[i]; s -= 0.02 * Math.abs(c) * H * F.use.length; if (s > best0) { best0 = s; t0 = i; } });
    for (const col of F.use) { col.ref = col.best[t0]; col.refQ = 0; for (const m of col.tries[t0]) for (const e of [0, 0.5, -0.5]) col.refQ = Math.max(col.refQ, pathSum(F, col, m + e, F.plain[t0], 3)); }
    // the first, coarse search looks at the dozen columns with the clearest pattern, spread across the picture
    F.few = F.use.slice().sort((p, q) => Math.max(...q.best) - Math.max(...p.best)).slice(0, 13); out.tilt = F.tilts[t0]; out.plain = best0;
    const ks = [1.08, 1.15, 1.22, 1.3, 1.39, 1.49, 1.6, 1.74], rs = [0, 0.08, 0.16, 0.26, 0.38], all = [], tl = Array.from(new Set([0, t0].concat(F.tilts.map((c, i) => i).filter(i => Math.abs(F.tilts[i] - F.tilts[t0]) * H < 0.07))));
    for (let y = 0.14; y < 0.84; y += 0.02) for (const r of rs) { if (y + r > 0.92) continue; for (const k of ks) for (const ti of tl) { const p = { y0: y * H, y1: H, k, ramp: r * H, kx: 1 }, w = weighAt(F, p, ti, false, true); all.push(Object.assign(p, w, { ti })); } }
    all.sort((p, q) => q.v - p.v); let best = null;
    for (const s0 of all.slice(0, 5)) {
      let b = Object.assign({}, s0, weighAt(F, s0, s0.ti)), dy = 0.014 * H, dk = 0.035, dr = 0.05 * H;
      for (let it = 0; it < 5; it++) { for (let g = 0; g < 4; g++) { let moved = false; for (const [a, c, e] of [[dy, 0, 0], [-dy, 0, 0], [0, dk, 0], [0, -dk, 0], [0, 0, dr], [0, 0, -dr], [dy, 0, -dr], [-dy, 0, dr]]) { const p = { y0: b.y0 + a, y1: H, k: b.k + c, ramp: Math.max(0, b.ramp + e), kx: 1 }; if (p.k < 1.03 || p.k > 2.1 || p.y0 < 0.05 * H || p.y0 + p.ramp > 0.95 * H) continue; const w = weighAt(F, p, b.ti); if (w.v > b.v + 1e-6) { b = Object.assign(p, w, { ti: b.ti }); moved = true; } } if (!moved) break; } dy /= 1.7; dk /= 1.7; dr /= 1.7; }
      if (!best || b.v > best.v) best = b;
    }
    refine(F, best, weighAt(F, best, best.ti, true).each.filter(e => e.s > 3).sort((p, q) => q.s - p.s).slice(0, 14));
    const w = weighAt(F, best, best.ti, true); out.on = best.on; out.off = best.off; out.lock = best.lock; out.marks = best.marks; out.wins = best.wins; out.loses = best.loses; out.alt = best.alt || 0; out.grow = best.grow || 0; out.low = (best.low || 0) * F.scale; out.open = !!best.open; out.show = (best.show || []).map(o => ({ x0: o.x0 * F.scale, x1: o.x1 * F.scale, ys: o.ys.map(y => y * F.scale) })); out.v = best.v; out.yes = w.yes; out.no = w.no; out.k = best.k; out.y0 = best.y0 * F.scale; out.ramp = best.ramp * F.scale; out.y1 = H * F.scale; out.tiltUsed = best.c == null ? F.tilts[best.ti] : best.c; out.slant = Math.abs(out.tiltUsed) * H; out.found = out.v >= 4 && out.wins >= 3 && out.loses <= 0.25 * out.wins && out.lock >= 0.22 && out.on > 1.15 * out.off; out.sure = out.found && out.on > 1.25 * out.off && !out.alt;
    out.each = w.each.filter(e => e.gain > 1.5).map(e => ({ x0: e.col.x0 * F.scale, x1: e.col.x1 * F.scale, gain: e.gain, period: F.scale / (F.fs[0] * Math.pow(2, e.m / PER)) }));
    return out;
  };
  /* For each row: the strongest stretch that could start there without the regular patterns objecting.
     An even pattern that runs straight through a row is proof that nothing starts at it. */
  R.limits = function (F) {
    prepare(F); const out = [], H = F.h; if (F.use.length < 3) return out; if (F.use[0].ref == null) R.solve(F);
    const tis = F.tilts.map((c, i) => i);
    for (let y = 0.16; y < 0.86; y += 0.033) { let k = 1; for (const q of [1.05, 1.08, 1.12, 1.2, 1.32, 1.5, 1.72]) { let m = -99; for (const r of [0, 0.12, 0.28]) if (y + r < 0.94) for (const ti of tis) m = Math.max(m, weighAt(F, { y0: y * H, y1: H, k: q, ramp: r * H, kx: 1 }, ti, false, true).v); if (m > -5) k = q; } out.push({ y: y * H * F.scale, k }); }
    return out;
  };
  R.weigh = function (F, p) { prepare(F); if (!F.use.length) return { v: 0, yes: 0, no: 0 }; if (F.use[0].ref == null) R.solve(F); if (F.use[0].ref == null) return { v: 0, yes: 0, no: 0 }; let b = null; const q = AF.zoom(p, 1 / F.scale); q.y1 = Math.min(F.h, q.y1); for (let ti = 0; ti < F.tilts.length; ti++) { const w = weighAt(F, q, ti); if (!b || w.v > b.v) b = w; } return b; };

  if (typeof module !== "undefined" && module.exports) module.exports = AF;
})(typeof globalThis !== "undefined" ? globalThis : this);
