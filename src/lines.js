/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* Ruler 2: straight things. No DOM.

   A camera draws every straight line in the world as a straight line, whatever angle it looks from.
   Moving rows of pixels up or down does not: where the stretch starts, every slanted line bends, all
   of them at the same rows and by the same factor. So
     · several unrelated slanted lines that bend together, and all come straight under one single
       undoing, show a stretch and measure it;
     · long slanted lines that run straight through a row show that nothing starts there.
   The second half is what no other ruler can do: it can say "not stretched". It works on resized and
   compressed pictures too. Vertical and horizontal lines say nothing (a stretch leaves them straight). */
(function (root) {
  "use strict";
  const AF = root.AF || (root.AF = {});
  const L = AF.lines = {};
  const SIDE = 1400;                                  // working size: fine enough to place an edge, coarse enough to be quick

  function downscale(g, w, h, side) {
    const s = Math.max(1, Math.max(w, h) / side), W = Math.floor(w / s), H = Math.floor(h / s), o = new Float32Array(W * H);
    if (s === 1) { for (let i = 0; i < o.length; i++) o[i] = g[i]; return { g: o, w: W, h: H, s: 1 }; }
    const tmp = new Float32Array(W * h), xs = [];
    for (let x = 0; x < W; x++) { const a = x * s, b = Math.min(w, (x + 1) * s), q = []; for (let i = Math.floor(a); i < Math.min(w, Math.ceil(b)); i++) q.push(i, (Math.min(b, i + 1) - Math.max(a, i)) / (b - a)); xs.push(q); }
    for (let y = 0; y < h; y++) { const r = y * w, t = y * W; for (let x = 0; x < W; x++) { const q = xs[x]; let v = 0; for (let j = 0; j < q.length; j += 2) v += g[r + q[j]] * q[j + 1]; tmp[t + x] = v; } }
    for (let y = 0; y < H; y++) { const a = y * s, b = Math.min(h, (y + 1) * s), t = y * W; for (let i = Math.floor(a); i < Math.min(h, Math.ceil(b)); i++) { const q = (Math.min(b, i + 1) - Math.max(a, i)) / (b - a), r = i * W; for (let x = 0; x < W; x++) o[t + x] += q * tmp[r + x]; } }
    return { g: o, w: W, h: H, s };
  }
  function gauss(src, w, h, sig) {
    const r = Math.ceil(2.5 * sig), k = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / 2 / sig / sig); k.push(v); t += v; } for (let i = 0; i < k.length; i++) k[i] /= t;
    const a = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) { const q = x + i; s += k[i + r] * src[y * w + (q < 0 ? 0 : q >= w ? w - 1 : q)]; } a[y * w + x] = s; }
    for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) { const q = y + i, o = (q < 0 ? 0 : q >= h ? h - 1 : q) * w, kk = k[i + r], t2 = y * w; for (let x = 0; x < w; x++) b[t2 + x] += kk * a[o + x]; }
    return b;
  }

  /* ------------------------------------------------------------ edges → smooth chains */
  function chains(g, W, H, opt) {
    const lo = opt.lo, hi = opt.hi, minLen = opt.minLen, N = W * H, gx = new Float32Array(N), gy = new Float32Array(N), M = new Float32Array(N), ex = new Float32Array(N), ey = new Float32Array(N), on = new Uint8Array(N);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, a = g[i + 1] - g[i - 1], b = g[i + W] - g[i - W]; gx[i] = a; gy[i] = b; M[i] = Math.sqrt(a * a + b * b); }
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x, m = M[i]; if (m < lo) continue; const ax = Math.abs(gx[i]), ay = Math.abs(gy[i]); let a, b, dx, dy;
      if (ax >= ay) { const t = gy[i] / gx[i], s = t >= 0 ? 1 : -1, u = Math.abs(t); a = M[i + 1] * (1 - u) + M[i + 1 + s * W] * u; b = M[i - 1] * (1 - u) + M[i - 1 - s * W] * u; dx = 1; dy = t; }
      else { const t = gx[i] / gy[i], s = t >= 0 ? 1 : -1, u = Math.abs(t); a = M[i + W] * (1 - u) + M[i + W + s] * u; b = M[i - W] * (1 - u) + M[i - W - s] * u; dx = t; dy = 1; }
      if (m < a || m <= b) continue; const den = a - 2 * m + b, d = den < 0 ? 0.5 * (b - a) / den : 0; on[i] = 1; ex[i] = x + d * dx; ey[i] = y + d * dy;
    }
    const used = new Uint8Array(N), order = []; for (let i = 0; i < N; i++) if (on[i] && M[i] >= hi) order.push(i); order.sort((p, q) => M[q] - M[p]);
    const near = [[], []]; for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) near[r - 1].push([dx, dy, dy * W + dx, Math.hypot(dx, dy)]);
    function follow(start, dir) {
      const pts = []; let i = start, tx = -gy[i] / M[i] * dir, ty = gx[i] / M[i] * dir;
      for (;;) {
        let bi = -1, bs = -1; const x = i % W, y = (i / W) | 0; if (x < 4 || y < 4 || x >= W - 4 || y >= H - 4) break;
        for (let r = 0; r < 2 && bi < 0; r++) for (const n of near[r]) {
          const q = i + n[2]; if (!on[q] || used[q]) continue; const along = (n[0] * tx + n[1] * ty) / n[3]; if (along < 0.6) continue;
          const dot = (gx[q] * gx[i] + gy[q] * gy[i]) / (M[q] * M[i]); if (dot < 0.88) continue; const sc = along + dot + 0.1 * Math.min(1, M[q] / M[i]) - 0.3 * r; if (sc > bs) { bs = sc; bi = q; }
        }
        if (bi < 0) break; used[bi] = 1; pts.push(bi); i = bi;
        let ax = -gy[i] / M[i], ay = gx[i] / M[i]; if (ax * tx + ay * ty < 0) { ax = -ax; ay = -ay; } tx = 0.6 * tx + 0.4 * ax; ty = 0.6 * ty + 0.4 * ay; const l = Math.sqrt(tx * tx + ty * ty) || 1; tx /= l; ty /= l;
      }
      return pts;
    }
    const out = [];
    for (const s of order) { if (used[s]) continue; used[s] = 1; const f = follow(s, 1), b = follow(s, -1), ids = b.reverse().concat([s], f); if (ids.length >= minLen) out.push({ x: Float32Array.from(ids, i => ex[i]), y: Float32Array.from(ids, i => ey[i]) }); }
    return out;
  }
  /* Cut where a chain turns a real corner; a bend that a filter could cause is kept whole. */
  function pieces(c, minLen) {
    const n = c.x.length, k = 9, out = [], dir = new Float32Array(n); let a = 0;
    for (let i = 0; i < n; i++) { const p = Math.max(0, i - k), q = Math.min(n - 1, i + k); dir[i] = Math.atan2(c.y[q] - c.y[p], c.x[q] - c.x[p]); }
    for (let i = k; i < n - k; i++) { let d = dir[Math.min(n - 1, i + k - 1)] - dir[i - k]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) > 0.32) { if (i - a >= minLen) out.push([a, i]); a = i; } }
    if (n - a >= minLen) out.push([a, n]); return out;
  }

  /* g: grey picture. → pieces of edges as short lists of averaged points (knots), in working pixels. */
  L.find = function (g, w, h, opt) {
    opt = opt || {}; const d = downscale(g, w, h, opt.side || SIDE), b = gauss(d.g, d.w, d.h, 1), min = Math.max(36, 0.045 * Math.max(d.w, d.h)), out = [];
    for (const c of chains(b, d.w, d.h, { lo: 4, hi: 9, minLen: min })) for (const [p, q] of pieces(c, min)) {
      const n = q - p, K = Math.min(26, Math.floor(n / 3)), X = new Float32Array(K), Y = new Float32Array(K), W = new Float32Array(K);
      for (let j = 0; j < K; j++) { const u = p + Math.floor(j * n / K), v = p + Math.floor((j + 1) * n / K); let sx = 0, sy = 0; for (let i = u; i < v; i++) { sx += c.x[i]; sy += c.y[i]; } X[j] = sx / (v - u); Y[j] = sy / (v - u); }
      const dx = X[K - 1] - X[0], dy = Y[K - 1] - Y[0]; if (Math.abs(dx) < 3 || Math.abs(dy) < 6) continue;       // upright or level: a stretch does not bend it
      for (let j = 0; j < K; j++) { const u = Math.max(0, j - 2), v = Math.min(K - 1, j + 2), ax = X[v] - X[u], ay = Y[v] - Y[u]; W[j] = ay * ay / (ax * ax + ay * ay + 1e-9); }   // turns a sideways miss into a distance from the line
      out.push({ x: X, y: Y, w: W, K, x0: X[0], y0: Y[0], x1: X[K - 1], y1: Y[K - 1], top: Math.min(Y[0], Y[K - 1]), bot: Math.max(Y[0], Y[K - 1]) });
    }
    // edges of one and the same thing (both sides of a strip, a leg, a board) are one witness, not many
    out.sort((p, q) => (q.bot - q.top) - (p.bot - p.top)); let groups = 0;
    const xAt = (c, y) => c.x0 + (c.x1 - c.x0) * (y - c.y0) / ((c.y1 - c.y0) || 1e-6);
    for (let i = 0; i < out.length; i++) { const c = out[i]; c.group = -1; for (let j = 0; j < i && c.group < 0; j++) { const e = out[j], a = Math.max(c.top, e.top), z = Math.min(c.bot, e.bot); if (z - a < 0.4 * (c.bot - c.top)) continue; const m = (a + z) / 2; if (Math.abs(xAt(c, m) - xAt(e, m)) < 0.045 * d.w && Math.abs(xAt(c, a) - xAt(e, a) - xAt(c, z) + xAt(e, z)) < 0.05 * d.w) c.group = e.group; } if (c.group < 0) c.group = groups++; }
    return { w: d.w, h: d.h, scale: d.s, list: out, groups };
  };

  /* ------------------------------------------------------------ how straight, after undoing? */
  /* Distance (rms, working pixels) of a chain's knots from the best straight line, once the rows have
     been put back with pos (row → original row). */
  function crooked(c, pos) {
    let s = 0, sp = 0, sx = 0, spp = 0, spx = 0, sxx = 0; const x0 = c.x0, y0 = c.y0;
    for (let j = 0; j < c.K; j++) { const w = c.w[j], y = c.y[j], i = y | 0, p = pos ? pos[i] + (pos[i + 1] - pos[i]) * (y - i) - y0 : y - y0, x = c.x[j] - x0; s += w; sp += w * p; sx += w * x; spp += w * p * p; spx += w * p * x; sxx += w * x * x; }
    const vp = spp - sp * sp / s, cx = spx - sp * sx / s, vx = sxx - sx * sx / s; return Math.sqrt(Math.max(0, vx - (vp > 1e-9 ? cx * cx / vp : 0)) / c.K);
  }
  /* The price of a miss: straight things are straight to a quarter of a pixel; beyond that the edge
     is taken for something curved, at a fixed price, so one arm or skirt cannot outvote the room. */
  const CURVE = 9, price = r => -Math.log(Math.exp(-6 * Math.log(1 + r * r / 0.06)) + Math.exp(-CURVE));
  function table(p, H) { const t = new Float32Array(H + 2); for (let y = 0; y < H + 2; y++) t[y] = AF.unmapY(y, p); return t; }
  /* Evidence for a stretch p (in working pixels) against none: positive = lines come straight. */
  function weigh(F, p, detail) {
    const t = table(p, F.h), G = new Float64Array(F.groups), each = detail ? [] : null;
    for (const c of F.list) { if (c.bot <= p.y0 + 2) { if (each) each.push(0); continue; } const e = c.now - price(crooked(c, t)); G[c.group] += e; if (each) each.push(e); }
    let v = 0, yes = 0, no = 0; for (let i = 0; i < G.length; i++) { const e = Math.max(-10, Math.min(10, G[i])); v += e; if (e > 2.5) yes++; else if (e < -2.5) no++; }
    return { v, yes, no, each };
  }
  L.weigh = function (F, p) { prepare(F); const q = AF.zoom(p, 1 / F.scale); q.y1 = Math.min(F.h, q.y1); return weigh(F, q, true); };
  function prepare(F) { if (F.ready) return; for (const c of F.list) { c.miss = crooked(c, null); c.now = price(c.miss); } F.ready = true; }

  /* → { found, k, y0, ramp, v, yes, no }  the stretch that straightens the picture best,
       { limit: [{y, k}] }                 for each row: the strongest stretch that could start there unseen */
  L.solve = function (F) {
    prepare(F); const H = F.h, out = { found: false, v: 0, yes: 0, no: 0, limit: [], lines: F.list.length }; if (!F.list.length) return out;
    const ks = [1.07, 1.12, 1.18, 1.25, 1.33, 1.43, 1.55, 1.7], rs = [0, 0.07, 0.14, 0.23, 0.34, 0.46], ys = []; for (let y = 0.1; y < 0.86; y += 0.0165) ys.push(y * H);
    const all = []; for (const y0 of ys) for (const r of rs) { if (y0 + r * H > 0.96 * H) continue; for (const k of ks) { const p = { y0, y1: H, k, ramp: r * H, kx: 1 }, w = weigh(F, p); all.push(Object.assign(p, w)); } }
    all.sort((p, q) => q.v - p.v); let best = null;
    for (const s of all.slice(0, 6)) {
      let b = s, dy = 0.012 * H, dk = 0.04, dr = 0.05 * H;
      for (let it = 0; it < 7; it++) { for (let g = 0; g < 4; g++) { let moved = false; for (const [a, c, e] of [[dy, 0, 0], [-dy, 0, 0], [0, dk, 0], [0, -dk, 0], [0, 0, dr], [0, 0, -dr], [dy, 0, -dr], [-dy, 0, dr]]) { const p = { y0: b.y0 + a, y1: H, k: b.k + c, ramp: Math.max(0, b.ramp + e), kx: 1 }; if (p.k < 1.02 || p.k > 2.2 || p.y0 < 0.03 * H || p.y0 + p.ramp > 0.97 * H) continue; const w = weigh(F, p); if (w.v > b.v + 1e-6) { b = Object.assign(p, w); moved = true; } } if (!moved) break; } dy /= 1.8; dk /= 1.8; dr /= 1.8; }
      if (!best || b.v > best.v) best = b;
    }
    // the best one that is clearly different, to see how sharp the answer is
    let rival = 0; for (const p of all) if (Math.abs(p.k / best.k - 1) > 0.08 || Math.abs(p.y0 + p.ramp / 2 - best.y0 - best.ramp / 2) > 0.12 * H) rival = Math.max(rival, p.v);
    // how strong a stretch could hide: per starting row, the largest factor the straight lines do not object to
    for (let i = 0; i < ys.length; i += 2) { let k = 1; const hide = q => { let m = -99; for (const r of [0, 0.1, 0.25]) if (ys[i] + r * H < 0.96 * H) m = Math.max(m, weigh(F, { y0: ys[i], y1: H, k: q, ramp: r * H, kx: 1 }).v); return m > -7; }; for (const q of [1.05, 1.08, 1.12, 1.2, 1.32, 1.5, 1.72]) if (hide(q)) k = q; out.limit.push({ y: ys[i] * F.scale, k }); }
    const w = weigh(F, best, true); out.each = w.each; out.v = best.v; out.rival = rival; out.yes = w.yes; out.no = w.no; out.k = best.k; out.y0 = best.y0 * F.scale; out.ramp = best.ramp * F.scale; out.y1 = H * F.scale;
    return out;
  };
  /* The person says "this is really one straight line": pieces ids of F.list, taken at their word.
     → { straight, from, to, miss }         it is straight as it is, so nothing starts between those rows
       { k, y0, ramp, before, after, ... }  the undoing that makes it straight, and how far off it was */
  L.fit = function (F, ids) {
    prepare(F); const P = ids.map(i => F.list[i]).filter(Boolean); if (!P.length) return null; const H = F.h;
    // pieces of one line, broken by something in front of it, count as one
    const X = [], Y = [], K = P.reduce((v, c) => v + c.K, 0); P.slice().sort((a, b) => a.top - b.top).forEach(c => { for (let j = 0; j < c.K; j++) { X.push(c.x[j]); Y.push(c.y[j]); } });
    const order = Y.map((y, i) => i).sort((a, b) => Y[a] - Y[b]), c = { x: Float32Array.from(order, i => X[i]), y: Float32Array.from(order, i => Y[i]), w: new Float32Array(K), K }; c.x0 = c.x[0]; c.y0 = c.y[0]; c.x1 = c.x[K - 1]; c.y1 = c.y[K - 1]; c.top = c.y0; c.bot = c.y1;
    { const ax = c.x1 - c.x0, ay = c.y1 - c.y0, w = ay * ay / (ax * ax + ay * ay + 1e-9); c.w.fill(w); }
    const raw = crooked(c, null), out = { from: c.top * F.scale, to: c.bot * F.scale, before: raw * F.scale, pieces: P.length }; if (c.bot - c.top < 0.06 * H) { out.short = true; return out; }
    const cost = p => { const r = crooked(c, table(p, H)); return r * r; }; let b = null;
    for (let y = c.top + 0.04 * H; y < c.bot - 0.03 * H; y += 0.012 * H) for (const r of [0, 0.08, 0.18, 0.3]) { if (y + r * H > c.bot) continue; for (const k of [0.8, 0.9, 1.06, 1.12, 1.2, 1.3, 1.42, 1.56, 1.75]) { const p = { y0: y, y1: H, k, ramp: r * H, kx: 1 }, v = cost(p) + 1e-4 * r; if (!b || v < b.v) b = Object.assign(p, { v }); } }
    if (!b) { out.short = true; return out; }
    let dy = 0.01 * H, dk = 0.03, dr = 0.05 * H; for (let it = 0; it < 12; it++) { for (let g = 0; g < 6; g++) { let moved = false; for (const [a, e, r] of [[dy, 0, 0], [-dy, 0, 0], [0, dk, 0], [0, -dk, 0], [0, 0, dr], [0, 0, -dr], [dy, dk, 0], [-dy, -dk, 0], [dy, -dk, 0], [-dy, dk, 0]]) { const p = { y0: b.y0 + a, y1: H, k: b.k + e, ramp: Math.max(0, b.ramp + r), kx: 1 }; if (p.k < 0.6 || p.k > 2.6 || p.y0 < c.top || p.y0 + p.ramp > c.bot) continue; const v = cost(p) + 1e-4 * p.ramp / H; if (v < b.v - 1e-9) { b = Object.assign(p, { v }); moved = true; } } if (!moved) break; } dy /= 1.8; dk /= 1.8; dr /= 1.8; }
    // a fade has to earn its place
    if (b.ramp > 0) { let s = null; for (let y = b.y0; y <= b.y0 + b.ramp; y += Math.max(1, b.ramp / 24)) for (let e = -0.1; e <= 0.1; e += 0.02) { const p = { y0: y, y1: H, k: b.k + e, ramp: 0, kx: 1 }, v = cost(p); if (!s || v < s.v) s = Object.assign(p, { v }); } if (s && Math.sqrt(s.v) < Math.sqrt(b.v) + 0.12) b = s; }
    const after = Math.sqrt(Math.max(0, b.v)); out.after = after * F.scale;
    // how big a stretch could hide in this line: the smallest factor that would bend it by more than it is bent
    const hide = k => { let m = 9; for (let y = c.top + 0.12 * (c.bot - c.top); y < c.bot - 0.12 * (c.bot - c.top); y += 0.03 * H) { const r = crooked(c, table({ y0: y, y1: H, k, ramp: 0, kx: 1 }, H)); m = Math.min(m, r); } return m < Math.max(0.45, 1.5 * raw); };
    out.limit = 2; for (const k of [1.03, 1.05, 1.08, 1.12, 1.17, 1.25, 1.4, 1.7]) if (!hide(k)) { out.limit = k; break; }
    if (raw < 0.42 || raw - after < 0.22 || after > 0.55 * raw) { out.straight = raw < 0.7; out.curved = !out.straight; return out; }
    out.k = b.k; out.y0 = b.y0 * F.scale; out.ramp = b.ramp * F.scale; out.y1 = H * F.scale; return out;
  };
  /* The pieces as polylines in the picture's own pixels: [[x, y, x, y, ...], ...] */
  L.draw = F => F.list.map(c => { const o = []; for (let j = 0; j < c.K; j += c.K > 14 ? 2 : 1) o.push(Math.round(c.x[j] * F.scale), Math.round(c.y[j] * F.scale)); o.push(Math.round(c.x1 * F.scale), Math.round(c.y1 * F.scale)); return o; });
  L._ = { crooked, price, downscale, gauss, chains, pieces, table };

  if (typeof module !== "undefined" && module.exports) module.exports = AF;
})(typeof globalThis !== "undefined" ? globalThis : this);
