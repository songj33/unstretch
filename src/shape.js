/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* Something square or round, framed by hand. A hand is off by a few pixels, so the frame is pulled
   onto the edges beside it, in colour (a red ball on brown boards can have no edge at all in grey).
   Every stretch of outline may be missing or belong to something else, so the shape is the one most
   of the outline agrees on, and `eh`, `ew` say how many pixels its height and width may be off. */
(function (root) {
  "use strict";
  const AF = root.AF || (root.AF = {}), hyp = Math.hypot;

  /* candidate edges along the normal through (px, py): offset, strength, colour step outside → inside */
  function edges(im, px, py, nx, ny, R, keep) {
    const { d, w, h } = im, n = Math.ceil(R) * 2 + 1, m = (n - 1) / 2, C = 3, p = new Float32Array((n + 6) * C), out = [];
    for (let i = 0; i < n + 6; i++) for (let t = -1; t <= 1; t++) { // three samples across, to calm the noise
      const o = i - m - 3, X = Math.min(w - 1.001, Math.max(0, px + nx * o - ny * t)), Y = Math.min(h - 1.001, Math.max(0, py + ny * o + nx * t)), x = X | 0, y = Y | 0, a = X - x, b = Y - y, q = (y * w + x) * 4;
      for (let c = 0; c < C; c++) p[i * C + c] += (d[q + c] * (1 - a) * (1 - b) + d[q + 4 + c] * a * (1 - b) + d[q + w * 4 + c] * (1 - a) * b + d[q + w * 4 + 4 + c] * a * b) / 3;
    }
    const s = new Float32Array(n), v = new Float32Array(n * C);
    for (let i = 0; i < n; i++) { let e = 0; for (let c = 0; c < C; c++) { const j = i + 3, u = (p[(j - 1) * C + c] + p[(j - 2) * C + c] - p[(j + 1) * C + c] - p[(j + 2) * C + c]) / 2; v[i * C + c] = u; e += u * u; } s[i] = Math.sqrt(e); }
    for (let i = 1; i < n - 1; i++) if (s[i] >= s[i - 1] && s[i] > s[i + 1] && s[i] > 5) { const q = s[i - 1] - 2 * s[i] + s[i + 1], o = i - m + (q < 0 ? 0.5 * (s[i - 1] - s[i + 1]) / q : 0); out.push({ o, s: s[i], v: [v[i * C], v[i * C + 1], v[i * C + 2]] }); }
    return out.sort((a, b) => b.s - a.s).slice(0, keep);
  }
  /* solve A x = y for a small symmetric system */
  function solve(A, y) { const n = y.length; A = A.map((r, i) => r.concat(y[i])); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; if (Math.abs(A[p][i]) < 1e-12) return null; [A[i], A[p]] = [A[p], A[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let c = i; c <= n; c++) A[j][c] -= f * A[i][c]; } } return A.map((r, i) => r[n] / r[i]); }

  /* upright ellipse; b = { x, y, w, h } in pixels of im = { d: RGBA, w, h } */
  function ellipse(im, b) {
    const N = 144, cx0 = b.x + b.w / 2, cy0 = b.y + b.h / 2, a0 = b.w / 2, b0 = b.h / 2, R = Math.max(5, Math.min(40, 0.17 * Math.min(b.w, b.h))), P = []; let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < N; i++) { const t = 2 * Math.PI * i / N, c = Math.cos(t), s = Math.sin(t); let nx = c / a0, ny = s / b0; const l = hyp(nx, ny); nx /= l; ny /= l; const px = cx0 + a0 * c, py = cy0 + b0 * s; for (const e of edges(im, px, py, nx, ny, R, 3)) P.push({ i, x: px + nx * e.o, y: py + ny * e.o, s: e.s, v: e.v, near: 1 - 0.35 * (e.o / R) * (e.o / R) }); }
    if (P.length < 20) return null; const top = P.map(p => p.s).sort((p, q) => p - q)[Math.floor(P.length * 0.7)] || 1; for (const p of P) p.g = Math.min(1, p.s / top) * p.near;
    const by = Array.from({ length: N }, () => []); P.forEach(p => by[p.i].push(p)); const own = by.map((l, i) => i).filter(i => by[i].length);
    const dist = (E, p) => { const u = (p.x - E[0]) / E[2], v = (p.y - E[1]) / E[3], f = u * u + v * v; return (f - 1) / (2 * hyp(u / E[2], v / E[3]) || 1e-9); }, ok = E => E && E.every(isFinite) && Math.abs(E[0] - cx0) < R * 1.2 && Math.abs(E[1] - cy0) < R * 1.2 && Math.abs(E[2] - a0) < R * 1.2 && Math.abs(E[3] - b0) < R * 1.2;
    /* x² + By² + Cx + Dy + F = 0 through four points */
    const conic = q => { const r = solve(q.map(p => [p.y * p.y, p.x, p.y, 1]), q.map(p => -p.x * p.x)); if (!r || !(r[0] > 0)) return null; const cx = -r[1] / 2, cy = -r[2] / 2 / r[0], f = cx * cx + r[0] * cy * cy - r[3]; return f > 0 ? [cx, cy, Math.sqrt(f), Math.sqrt(f / r[0])] : null; };
    const pickOf = (E, tol) => { const got = []; for (const i of own) { let g = null, G = 0; for (const p of by[i]) { const e = Math.abs(dist(E, p)); if (e < tol) { const q = p.g * (1 - (e / tol) * (e / tol)); if (q > G) { G = q; g = p; } } } if (g) got.push([g, G]); } return got; };
    const tol = Math.max(1.4, 0.012 * Math.min(b.w, b.h)); let best = null, B = 0; const tryE = E => { if (!ok(E)) return; let s = 0; for (const q of pickOf(E, tol)) s += q[1]; if (s > B) { B = s; best = E; } }; tryE([cx0, cy0, a0, b0]);
    for (let k = 0; k < 900; k++) { const q = [], o = rnd() * own.length, set = new Set(); for (let j = 0; j < 4; j++) { const i = own[Math.floor(o + (j + 0.7 * (rnd() - 0.5)) * own.length / 4 + own.length) % own.length]; if (set.has(i)) break; set.add(i); q.push(by[i][Math.floor(rnd() * by[i].length)]); } if (q.length === 4) tryE(conic(q)); }
    if (!best) return null; let E = best, got = null, cov = null, sd = 0;
    for (let it = 0; it < 12; it++) { // least squares on the outline that agrees
      got = pickOf(E, tol * (it < 6 ? 1.6 : 1.1)); if (got.length < 12) return null; const A = [0, 1, 2, 3].map(() => [0, 0, 0, 0]), y = [0, 0, 0, 0]; let r2 = 0, n = 0;
      for (const [p, g] of got) { const u = (p.x - E[0]) / E[2], v = (p.y - E[1]) / E[3], l = hyp(u / E[2], v / E[3]) || 1e-9, J = [u / E[2] / l, v / E[3] / l, u * u / E[2] / l, v * v / E[3] / l], e = dist(E, p); for (let i = 0; i < 4; i++) { y[i] += g * J[i] * e; for (let j = 0; j < 4; j++) A[i][j] += g * J[i] * J[j]; } r2 += g * e * e; n += g; }
      for (let i = 0; i < 4; i++) A[i][i] += 1e-6; const s = solve(A, y); if (!s) break; E = E.map((v, i) => v + s[i]); sd = Math.sqrt(r2 / n); cov = A;
    }
    if (!ok(E)) return null; const e = i => { const u = [0, 0, 0, 0]; u[i] = 1; const s = solve(cov, u); return s ? Math.sqrt(Math.max(0, s[i])) : 9; }, S = Math.max(0.35, sd) * Math.sqrt(3), share = got.length / N; // neighbours share their errors: a third of them count
    return { x: E[0] - E[2], y: E[1] - E[3], w: 2 * E[2], h: 2 * E[3], ew: 2 * hyp(S * e(2), 0.15), eh: 2 * hyp(S * e(3), 0.15), share };
  }

  /* upright rectangle: a straight run of edge for each side, all four with the same change of colour */
  function rect(im, b) {
    const R = Math.max(5, Math.min(40, 0.17 * Math.min(b.w, b.h))), M = 60, sides = [[0, -1, b.x, b.y, b.w, 0], [0, 1, b.x, b.y + b.h, b.w, 0], [-1, 0, b.x, b.y, 0, b.h], [1, 0, b.x + b.w, b.y, 0, b.h]], all = [];
    for (const [nx, ny, X, Y, dx, dy] of sides) {
      const L = dx + dy, n = Math.min(M, Math.max(12, Math.round(L / 2))), P = []; for (let i = 0; i < n; i++) { const t = 0.12 + 0.76 * i / (n - 1); for (const e of edges(im, X + dx * t, Y + dy * t, nx, ny, R, 3)) P.push({ i, t: (t - 0.5) * L, o: e.o, s: e.s, v: e.v }); }
      if (P.length < n * 0.5) return null; const by = Array.from({ length: n }, () => []); P.forEach(p => by[p.i].push(p)); const top = P.map(p => p.s).sort((p, q) => p - q)[Math.floor(P.length * 0.75)] || 1, tol = 1.2, runs = [];
      const take = (o, m) => { const got = []; for (const l of by) { let g = null, G = 0; for (const p of l) { const e = Math.abs(p.o - o - m * p.t); if (e < tol) { const q = Math.min(1.5, p.s / top) * (1 - (e / tol) * (e / tol)); if (q > G) { G = q; g = p; } } } if (g) got.push([g, G]); } return got; };
      for (let i = 0; i < n; i += 2) for (const p of by[i]) for (const j of [(i + (n >> 1)) % n, (i + (n >> 2)) % n]) for (const q of by[j]) { if (p === q || Math.abs(p.t - q.t) < 0.2 * L) continue; const m = (q.o - p.o) / (q.t - p.t), o = p.o - m * p.t; if (Math.abs(m) > 0.07 || Math.abs(o) > R) continue; const got = take(o, m), s = got.reduce((a, g) => a + g[1], 0); runs.push({ o, m, s, got }); }
      runs.sort((p, q) => q.s - p.s); const kept = []; for (const r of runs) { if (kept.length >= 5) break; if (kept.some(k => Math.abs(k.o - r.o) < 1.6)) continue;
        let { o, m, got } = r, sd = 0; for (let it = 0; it < 6; it++) { let a = 0, bb = 0, c = 0, u = 0, v = 0; for (const [p, g] of got) { a += g; bb += g * p.t; c += g * p.t * p.t; u += g * p.o; v += g * p.t * p.o; } const D = a * c - bb * bb; if (D < 1e-6) break; o = (u * c - v * bb) / D; m = (a * v - bb * u) / D; sd = Math.sqrt(got.reduce((z, [p, g]) => z + g * (p.o - o - m * p.t) * (p.o - o - m * p.t), 0) / a); got = take(o, m); if (!got.length) break; }
        if (got.length < 0.35 * n) continue; const col = [0, 1, 2].map(c => got.reduce((z, [p, g]) => z + g * p.v[c], 0) / got.reduce((z, [, g]) => z + g, 0)); kept.push({ o, s: r.s / n * (1 - 0.35 * (o / R) * (o / R)), col, share: got.length / n, e: hyp(Math.max(0.3, sd) / Math.sqrt(Math.max(1, got.length / 3)), 0.15) }); }
      if (!kept.length) return null; all.push(kept);
    }
    const like = (p, q) => { const a = hyp(...p.col), c = hyp(...q.col); return a && c ? (p.col[0] * q.col[0] + p.col[1] * q.col[1] + p.col[2] * q.col[2]) / (a * c) * Math.min(a, c) / Math.max(a, c) : 0; }; let best = null, B = -9;
    for (const T of all[0]) for (const D of all[1]) for (const L of all[2]) for (const Q of all[3]) { const s = T.s + D.s + L.s + Q.s + 0.45 * (like(T, D) + like(L, Q) + like(T, L) + like(D, Q)); if (s > B) { B = s; best = [T, D, L, Q]; } }
    const [T, D, L, Q] = best, w = b.w + L.o + Q.o, h = b.h + T.o + D.o; if (w < 4 || h < 4) return null; return { x: b.x - L.o, y: b.y - T.o, w, h, ew: hyp(L.e, Q.e), eh: hyp(T.e, D.e), share: Math.min(...best.map(q => q.share)) };
  }

  AF.shape = { ellipse, rect };
})(typeof self !== "undefined" ? self : globalThis);
