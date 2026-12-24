/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* Ruler 4, for films only: the shake of the camera. No DOM.

   Nobody holds a phone quite still. From one frame to the next the whole background slides a little, and
   whatever is far away or flat slides like a plane: eight numbers describe where every point of it goes.
   A filter that pulls the rows below some row by k also makes everything there move up and down k times as
   far, but not sideways, and no camera movement can do that. So undo a proposed stretch in the tracks, fit
   the eight numbers to every pair of frames, and see how much is left unexplained. The stretch that leaves
   the least is the answer. This is about where things are, not about pixels, so a platform may save the
   film as badly as it likes.
   It needs a camera that moves (a tripod says nothing) and a background that is mostly still. Captions laid
   over the film are left out, and so are the parts of the picture where somebody moves about.
   Things at different distances are what can imitate a stretch: when the camera travels, the near ones slide
   further. They do so sideways as well, and not in step with the trembling, so other explanations are tried
   too, and where one of them does nearly as well there is no reading. */
(function (root) {
  "use strict";
  const AF = root.AF || (root.AF = {}), K = AF.shake = {};
  const R = 7, SIDE = 2 * R + 1, AREA = SIDE * SIDE, BANDS = 16, EACH = 12, ACROSS = 12;

  /* Points are followed as the frames come in, from a frame to the one about an eighth of a second later: a trembling hand turns
     the phone, and turning moves near and far alike. Over longer times it also travels, and then near things slide past far ones.
     Where the picture moves fast, half of that time is enough. Only the last few frames are kept. */
  K.begin = (w, h) => ({ w, h, late: [], pairs: [], fast: [], dt: 0.133, begun: null, again: false });
  /* g: one small grey picture, t: its time in seconds. A film may be run more than once. */
  K.add = function (store, g, t) {
    const { late, pairs, w, h } = store; if (t === undefined) t = late.length ? late[late.length - 1].t + 1 / 30 : 0; if (late.length && (t <= late[late.length - 1].t || t > late[late.length - 1].t + 0.5)) { store.again = store.again || t <= late[late.length - 1].t; late.length = 0; } if (store.begun === null) store.begun = t; const f = { g, t, pyr: null }; late.push(f);
    let a = null; for (const q of late) if (q !== f && (!a || Math.abs(t - q.t - store.dt) < Math.abs(t - a.t - store.dt))) a = q;
    const gap = store.again ? 0.03 : t - store.begun < 3.1 ? 0.06 : 0.12; if (a && Math.abs(t - a.t - store.dt) < 0.36 * store.dt && !pairs.some(p => Math.abs(p.t - a.t) < gap - 0.002)) { const q = follow(a, f, w, h); if (q.length >= 4 * 40) { pairs.push({ t: a.t, q }); if (store.fast.length < 9) { const d = []; for (let i = 0; i < q.length; i += 4) d.push(Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1])); store.fast.push(middle(d)); if (store.fast.length === 5 && middle(store.fast) > 8) store.dt = 0.067; } } else pairs.push({ t: a.t, q: null }); }
    while (late.length && t - late[0].t > 0.2) late.shift();
  };
  const middle = a => { const s = Float64Array.from(a).sort(); return s.length ? s[s.length >> 1] : 0; };

  /* ------------------------------------------------------------ following points from one frame to another */
  function pyramid(f, w, h) {
    if (f.pyr) return f.pyr; const out = [{ g: f.g, w, h }];
    while (out.length < 4 && Math.min(out[out.length - 1].w, out[out.length - 1].h) > 90) { const p = out[out.length - 1], W = p.w >> 1, H = p.h >> 1, g = new Float32Array(W * H), a = p.g, v = p.w; for (let y = 0; y < H; y++) for (let x = 0, i = y * W, j = 2 * y * v; x < W; x++, i++, j += 2) g[i] = (a[j] + a[j + 1] + a[j + v] + a[j + v + 1]) / 4; out.push({ g, w: W, h: H }); }
    return f.pyr = out;
  }
  /* corners, the best one of every small square, and about as many in every band of rows and at either side */
  function corners(f, w, h) {
    const { g, w: W, h: H } = pyramid(f, w, h)[1] || { g: f.g, w, h }, n = W * H, xx = new Float32Array(n), xy = new Float32Array(n), yy = new Float32Array(n), up = W < w ? 2 : 1, C = up === 2 ? 9 : 18, edge = Math.ceil((R + 2) / up);
    for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) { const a = g[i + 1] - g[i - 1], b = g[i + W] - g[i - W]; xx[i] = a * a; xy[i] = a * b; yy[i] = b * b; }
    const blur = a => { const t = new Float32Array(n), o = new Float32Array(n); for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += a[y * W + x]; if (x > 4) s -= a[y * W + x - 5]; if (x > 3) t[y * W + x - 2] = s; } } for (let x = 0; x < W; x++) { let s = 0; for (let y = 0; y < H; y++) { s += t[y * W + x]; if (y > 4) s -= t[(y - 5) * W + x]; if (y > 3) o[(y - 2) * W + x] = s; } } return o; };
    const a = blur(xx), b = blur(xy), c = blur(yy), band = Array.from({ length: BANDS }, () => []);
    for (let cy = 0; cy < H; cy += C) for (let cx = 0; cx < W; cx += C) { let best = 60, at = -1; for (let y = Math.max(edge, cy); y < Math.min(H - edge, cy + C); y++) for (let x = Math.max(edge, cx), i = y * W + x; x < Math.min(W - edge, cx + C); x++, i++) { const m = (a[i] + c[i]) / 2, d = (a[i] - c[i]) / 2, v = m - Math.sqrt(d * d + b[i] * b[i]); if (v > best) { best = v; at = i; } } if (at >= 0) { const y = (at / W) | 0, x = at - y * W; band[Math.min(BANDS - 1, Math.floor(y * BANDS / H))].push([best, x * up, y * up]); } }
    // people stand in the middle and have the strongest corners; the background has its own share at either side
    return band.flatMap(q => { q.sort((p, r) => r[0] - p[0]); const zone = [[], [], []]; for (const c of q) { const z = zone[c[1] < 0.3 * w ? 0 : c[1] > 0.7 * w ? 2 : 1]; if (z.length < EACH) z.push(c); } return zone.flat(); });
  }
  const T = new Float32Array(AREA), GX = new Float32Array(AREA), GY = new Float32Array(AREA), out = new Float64Array(3);
  /* Lucas and Kanade's method on one level: the shift of the patch around (x, y), beginning with (dx, dy). Changes of brightness are allowed for. */
  function lk(A, B, x, y, dx, dy, turns) {
    const w = A.w, h = A.h, a = A.g, b = B.g; out[2] = 0; if (x < R + 1 || y < R + 1 || x >= w - R - 2 || y >= h - R - 2) return false;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, w00 = (1 - fx) * (1 - fy), w01 = fx * (1 - fy), w10 = (1 - fx) * fy, w11 = fx * fy; let sx = 0, sy = 0, xx = 0, xy = 0, yy = 0;
    for (let j = -R, k = 0; j <= R; j++) for (let i = -R, p = (y0 + j) * w + x0 - R; i <= R; i++, p++, k++) {
      let t, u, v; if (fx === 0 && fy === 0) { t = a[p]; u = (a[p + 1] - a[p - 1]) / 2; v = (a[p + w] - a[p - w]) / 2; }
      else { t = w00 * a[p] + w01 * a[p + 1] + w10 * a[p + w] + w11 * a[p + w + 1]; u = (w00 * (a[p + 1] - a[p - 1]) + w01 * (a[p + 2] - a[p]) + w10 * (a[p + w + 1] - a[p + w - 1]) + w11 * (a[p + w + 2] - a[p + w])) / 2; v = (w00 * (a[p + w] - a[p - w]) + w01 * (a[p + w + 1] - a[p - w + 1]) + w10 * (a[p + 2 * w] - a[p]) + w11 * (a[p + 2 * w + 1] - a[p + 1])) / 2; }
      T[k] = t; GX[k] = u; GY[k] = v; sx += u; sy += v; xx += u * u; xy += u * v; yy += v * v;
    }
    xx -= sx * sx / AREA; xy -= sx * sy / AREA; yy -= sy * sy / AREA; const det = xx * yy - xy * xy; if (det < 1e-3 * (xx + yy) * (xx + yy) || xx + yy < 20) return false; let e = 0;
    for (let n = 0; n < turns; n++) {
      const X = x + dx, Y = y + dy; if (!(X >= R + 1 && Y >= R + 1 && X < w - R - 2 && Y < h - R - 2)) return false; const X0 = Math.floor(X), Y0 = Math.floor(Y), gx = X - X0, gy = Y - Y0, c00 = (1 - gx) * (1 - gy), c01 = gx * (1 - gy), c10 = (1 - gx) * gy, c11 = gx * gy; let s = 0, bx = 0, by = 0; e = 0;
      for (let j = -R, k = 0; j <= R; j++) for (let i = -R, p = (Y0 + j) * w + X0 - R; i <= R; i++, p++, k++) { const d = c00 * b[p] + c01 * b[p + 1] + c10 * b[p + w] + c11 * b[p + w + 1] - T[k]; s += d; bx += d * GX[k]; by += d * GY[k]; e += d * d; }
      e = e / AREA - (s / AREA) * (s / AREA); bx -= s * sx / AREA; by -= s * sy / AREA; const ux = (xy * by - yy * bx) / det, uy = (xy * bx - xx * by) / det; dx += ux; dy += uy; if (ux * ux + uy * uy < 1e-4) break;
    }
    out[0] = dx; out[1] = dy; out[2] = e; return true;
  }
  /* points of frame a found again in frame b, and back again to where they came from */
  function follow(fa, fb, w, h) {
    const A = pyramid(fa, w, h), B = pyramid(fb, w, h), q = [];
    for (const [, x, y] of corners(fa, w, h)) {
      let dx = 0, dy = 0, ok = true; for (let l = A.length - 1; l >= 0; l--) { const s = 1 << l, o = l ? (0.5 - s / 2) / s : 0; if (lk(A[l], B[l], x / s + o, y / s + o, dx, dy, l ? 5 : 9)) { dx = out[0]; dy = out[1]; } else if (!l) ok = false; if (l) { dx *= 2; dy *= 2; } }
      if (!ok || Math.abs(dx) > 0.25 * w || Math.abs(dy) > 0.25 * h || !lk(B[0], A[0], x + dx, y + dy, -dx, -dy, 6)) continue; const ex = dx + out[0], ey = dy + out[1]; if (ex * ex + ey * ey < 0.09) q.push(x, y, x + dx, y + dy);
    } return q;
  }
  /* all that was followed, ready to be read; null if it is too little */
  K.tracks = function (store) { store.late.length = 0; return K.pack(store.pairs.filter(p => p.q).sort((a, b) => a.t - b.t).map(p => p.q), store.w, store.h); };
  /* Text, marks and frames laid over a film stand perfectly still while the picture moves. Leave their points out. */
  function bare(pairs, w, h) {
    const s = w / ACROSS, nc = ACROSS * Math.ceil(h / s), all = new Float64Array(nc), still = new Float64Array(nc), live = pairs.map(q => { const d = []; for (let i = 0; i < q.length; i += 4) d.push(Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1])); return middle(d) > 0.5; }), at = (q, i) => Math.min(ACROSS - 1, Math.floor(q[i] / s)) + ACROSS * Math.min(nc / ACROSS - 1, Math.floor(q[i + 1] / s)), rests = (q, i) => Math.abs(q[i + 2] - q[i]) < 0.12 && Math.abs(q[i + 3] - q[i + 1]) < 0.12;
    if (live.filter(v => v).length < 6) return pairs; pairs.forEach((q, g) => { if (live[g]) for (let i = 0; i < q.length; i += 4) { const c = at(q, i); all[c]++; if (rests(q, i)) still[c]++; } });
    return pairs.map(q => { const o = []; for (let i = 0; i < q.length; i += 4) { const c = at(q, i); if (still[c] >= 5 && still[c] > 0.3 * all[c] && rests(q, i)) continue; o.push(q[i], q[i + 1], q[i + 2], q[i + 3]); } return o; }).filter(q => q.length >= 4 * 30);
  }
  /* the tracks as numbers: columns from the middle, rows from the middle of the source picture, both in picture heights */
  K.pack = function (pairs, w, h) {
    pairs = bare(pairs, w, h); if (pairs.length < 6) return null;
    const start = [0]; let n = 0; for (const q of pairs) start.push(n += q.length >> 2); const X = new Float64Array(n), Y = new Float64Array(n), U = new Float64Array(n), V = new Float64Array(n), cell = new Int32Array(n), dx = [], dy = []; let i = 0; const s = w / ACROSS, down = Math.ceil(h / s);
    for (const q of pairs) for (let j = 0; j < q.length; j += 4, i++) { X[i] = (q[j] - w / 2) / h; Y[i] = (q[j + 1] + 0.5) / h; U[i] = (q[j + 2] - w / 2) / h; V[i] = (q[j + 3] + 0.5) / h; cell[i] = Math.min(ACROSS - 1, Math.floor(q[j] / s)) + ACROSS * Math.min(down - 1, Math.floor(q[j + 1] / s)); dx.push(Math.abs(q[j + 2] - q[j])); dy.push(Math.abs(q[j + 3] - q[j + 1])); }
    const tr = { w, h, n, pairs: pairs.length, start, X, Y, U, V, cell, cells: ACROSS * down, soft: 0.3 / h, w0: new Float64Array(n).fill(1), pr: new Float64Array(n).fill(1), move: [middle(dx), middle(dy)] };
    // begin with the sides, where there is seldom anybody
    for (let i = 0; i < n; i++) tr.pr[i] = tr.w0[i] = Math.abs(X[i]) * h / w > 0.26 ? 1 : 0.15; ground(tr, [null]); ground(tr, [null]); level(tr);
    const dxb = [], dyb = []; for (let i = 0; i < n; i++) if (tr.pr[i] > 0.5) { dxb.push(Math.abs(U[i] - X[i]) * h); dyb.push(Math.abs(V[i] - Y[i]) * h); } if (dxb.length > 200) tr.move = [middle(dxb), middle(dyb)];
    return tr;
  };
  /* How finely can points be followed here? Seen from what the camera's movement leaves over in the ground. Then the cost of doing nothing. */
  function level(tr) { const r = new Float64Array(tr.n); cost(tr, null, 12, tr.w0, 0, null, null, r); const good = []; for (let i = 0; i < tr.n; i++) if (tr.pr[i] > 0.5) good.push(Math.sqrt(r[i])); tr.soft = Math.max(0.06, Math.min(0.4, 1.5 * middle(good) * tr.h)) / tr.h; tr.base = cost(tr, null, 8, tr.w0); tr.total = tr.base.reduce((a, b) => a + b, 0); tr.mass = tr.pr.reduce((a, b) => a + b, 0); tr.misfit = tr.total / tr.mass; }
  /* What is ground, and what moves by itself? People stay in the same part of the picture for a few seconds. Squares in which the points
     hardly ever go along with the camera count little from here on. ps: with nothing undone, and with the stretch that is being considered. */
  function ground(tr, ps) {
    const best = new Float64Array(tr.cells), much = new Float64Array(tr.cells); for (let i = 0; i < tr.n; i++) much[tr.cell[i]]++;
    for (const p of ps) { const r = new Float64Array(tr.n), b = new Float64Array(tr.cells), cc = 1 / (tr.soft * tr.soft); cost(tr, p, 10, null, 0, null, null, r); for (let i = 0; i < tr.n; i++) b[tr.cell[i]] += 1 / (1 + r[i] * cc); for (let c = 0; c < tr.cells; c++) if (much[c]) best[c] = Math.max(best[c], b[c] / much[c]); }
    const order = []; for (let c = 0; c < tr.cells; c++) if (much[c] >= 6) order.push([best[c], much[c]]); order.sort((a, b) => b[0] - a[0]); let sum = 0, top = 1; const all = order.reduce((a, b) => a + b[1], 0); for (const [v, m] of order) { sum += m; if (sum > 0.12 * all) { top = v; break; } }
    for (let i = 0; i < tr.n; i++) { const c = tr.cell[i], t = much[c] < 6 ? 0.5 : (best[c] / top - 0.4) / 0.4; tr.pr[i] = Math.max(0.03, Math.min(1, t)); tr.w0[i] = tr.pr[i]; }
  }

  /* ------------------------------------------------------------ how well does a stretch explain the tracks? */
  /* original row of picture row y (both 0..1) under p = { y0, k, ramp, y1 }, and the factor there */
  let S1 = 1; function un(y, p) {
    const { y0, k, ramp, y1 } = p; if (y <= y0) { S1 = 1; return y; } if (y > y1) { const u = un(y1, p); S1 = 1; return u + y - y1; } const t = y - y0;
    if (ramp > 1e-6) { const a = (k - 1) / ramp; if (Math.abs(a) < 1e-9) { S1 = 1; return y; } if (t < ramp) { S1 = 1 + a * t; return y0 + Math.log(S1) / a; } S1 = k; return y0 + Math.log(k) / a + (t - ramp) / k; }
    S1 = k; return y0 + t / k;
  }
  const M = Array.from({ length: 9 }, () => new Float64Array(10)), th = new Float64Array(9);
  function solve(N) {
    for (let i = 0; i < N; i++) { let p = i; for (let r = i + 1; r < N; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; if (Math.abs(M[p][i]) < 1e-15) return false; if (p !== i) { const t = M[i]; M[i] = M[p]; M[p] = t; } for (let r = i + 1; r < N; r++) { const f = M[r][i] / M[i][i]; if (f) for (let c = i; c <= N; c++) M[r][c] -= f * M[i][c]; } }
    for (let i = N - 1; i >= 0; i--) { let v = M[i][N]; for (let c = i + 1; c < N; c++) v -= M[i][c] * th[c]; th[i] = v / M[i][i]; } return true;
  }
  const buf = { n: 0 }; function room(n) { if (buf.n < n) { buf.n = n; for (const k of ["x", "y", "u", "v", "sx", "sy", "w", "g"]) buf[k] = new Float64Array(n); } return buf; }
  /* What is left unexplained in every pair of frames after undoing p. how: what the stretch does to a point below its start —
     0 pulls the rows; 1 pulls sideways instead; 2 both alike, as if the part below were nearer to the camera. */
  function cost(tr, p, turns, keep, how, each, ways, raw) {
    const { X, Y, U, V, start, pairs, soft, pr } = tr, res = new Float64Array(pairs), b = room(tr.n), cc = 1 / (soft * soft), slip = !!(p && p.slip), N = slip ? 9 : 8, bg = b.g;
    for (let g = 0; g < pairs; g++) {
      const a = start[g], n = start[g + 1] - a; let J = 0;
      for (let i = 0; i < n; i++) {
        const j = a + i; let x = X[j], u = U[j], y = Y[j], v = V[j], sx = 1, sy = 1; if (p) { const yy = un(y, p), s = S1, vv = un(v, p), t = S1; if (how !== 1) { y = yy; v = vv; sy = s; } if (how) { x /= s; u /= t; sx = s; } }
        b.x[i] = x; b.u[i] = u; b.y[i] = y - 0.5; b.v[i] = v - 0.5; b.sx[i] = sx * sx; b.sy[i] = sy * sy; b.w[i] = tr.w0[j]; if (slip) bg[i] = p && how !== 1 && sy > 1 ? 1 - 1 / sy : 0;
      }
      const { x: bx, y: by, u: bu, v: bv, sx: bsx, sy: bsy, w: bw } = b;
      for (let it = 0; it <= turns; it++) {
        if (it) { J = 0; for (let i = 0; i < n; i++) { const x = bx[i], y = by[i], u = bu[i], v = bv[i], z = th[6] * x + th[7] * y, ex = th[0] + th[1] * x + th[2] * y - z * u - u + x, ey = th[3] + th[4] * x + th[5] * y - z * v - v + y - (slip ? th[8] * bg[i] : 0), e2 = ex * ex * bsx[i] + ey * ey * bsy[i], r = e2 * cc, q = pr[a + i]; if (raw && it === turns) raw[a + i] = e2; J += q * Math.log(1 + r); bw[i] = q / (1 + r); if (each && it === turns) each[a + i] = q * Math.log(1 + r); } if (it === turns) { if (ways) ways.push(Float64Array.from(th)); break; } }
        let p00 = 0, p01 = 0, p02 = 0, p11 = 0, p12 = 0, p22 = 0, q00 = 0, q01 = 0, q02 = 0, q11 = 0, q12 = 0, q22 = 0, c0 = 0, c1 = 0, c2 = 0, d0 = 0, d1 = 0, d2 = 0, e0 = 0, e1 = 0, e2 = 0, f0 = 0, f1 = 0, f2 = 0, g66 = 0, g67 = 0, g77 = 0, h0 = 0, h1 = 0, h2 = 0, k0 = 0, k1 = 0, k2 = 0, h6 = 0, h7 = 0;
        for (let i = 0; i < n; i++) {
          const x = bx[i], y = by[i], u = bu[i], v = bv[i], P = bw[i] * bsx[i], Q = bw[i] * bsy[i], xu = x * u, yu = y * u, xv = x * v, yv = y * v, du = u - x, dv = v - y, Px = P * x, Py = P * y, Qx = Q * x, Qy = Q * y;
          p00 += P; p01 += Px; p02 += Py; p11 += Px * x; p12 += Px * y; p22 += Py * y; q00 += Q; q01 += Qx; q02 += Qy; q11 += Qx * x; q12 += Qx * y; q22 += Qy * y;
          c0 -= P * xu; c1 -= Px * xu; c2 -= Py * xu; d0 -= P * yu; d1 -= Px * yu; d2 -= Py * yu; e0 -= Q * xv; e1 -= Qx * xv; e2 -= Qy * xv; f0 -= Q * yv; f1 -= Qx * yv; f2 -= Qy * yv;
          g66 += P * xu * xu + Q * xv * xv; g67 += P * xu * yu + Q * xv * yv; g77 += P * yu * yu + Q * yv * yv; h0 += P * du; h1 += Px * du; h2 += Py * du; k0 += Q * dv; k1 += Qx * dv; k2 += Qy * dv; h6 -= P * xu * du + Q * xv * dv; h7 -= P * yu * du + Q * yv * dv;
        }
        const e = 1e-9; M[0].set([p00 + e, p01, p02, 0, 0, 0, c0, d0, h0]); M[1].set([p01, p11 + e, p12, 0, 0, 0, c1, d1, h1]); M[2].set([p02, p12, p22 + e, 0, 0, 0, c2, d2, h2]); M[3].set([0, 0, 0, q00 + e, q01, q02, e0, f0, k0]); M[4].set([0, 0, 0, q01, q11 + e, q12, e1, f1, k1]); M[5].set([0, 0, 0, q02, q12, q22 + e, e2, f2, k2]); M[6].set([c0, c1, c2, e0, e1, e2, g66 + e, g67, h6]); M[7].set([d0, d1, d2, f0, f1, f2, g67, g77 + e, h7]);
        if (slip) { let s0 = 0, s1 = 0, s2 = 0, s6 = 0, s7 = 0, s8 = 0, r8 = 0; for (let i = 0; i < n; i++) if (bg[i]) { const q = bw[i] * bsy[i] * bg[i], y = by[i], v = bv[i]; s0 -= q; s1 -= q * bx[i]; s2 -= q * y; s6 += q * bx[i] * v; s7 += q * y * v; s8 += q * bg[i]; r8 -= q * (v - y); } for (let i = 0; i < 8; i++) { M[i][9] = M[i][8]; M[i][8] = 0; } M[3][8] = s0; M[4][8] = s1; M[5][8] = s2; M[6][8] = s6; M[7][8] = s7; M[8].set([0, 0, 0, s0, s1, s2, s6, s7, s8 + 1e-6, r8]); }
        if (!solve(N)) { J = NaN; break; }
      }
      res[g] = isFinite(J) ? J : tr.base ? tr.base[g] : 0; if (keep) for (let i = 0; i < n; i++) keep[a + i] = bw[i];
    } return res;
  }
  const add = a => { let s = 0; for (const v of a) s += v; return s; };
  /* explained by p, in points per track (thousandths); negative: undoing p makes it worse */
  const gain = (tr, p, turns, how) => (tr.total - add(cost(tr, p, turns || 4, null, how))) / tr.mass * 1000;
  const scale = (p, H) => ({ y0: p.y0 / H, k: p.k, ramp: (p.ramp || 0) / H, y1: p.y1 && p.y1 < H - 2 ? p.y1 / H : 2 });

  function climb(tr, p, d, how) {
    let best = gain(tr, p, 4, how), q = Object.assign({}, p), { y0: da, k: dk, ramp: dr, y1: de } = Object.assign({ y0: 0.02, k: 0.04, ramp: 0, y1: 0 }, d);
    for (; da > 0.0015 || dk > 0.004; da /= 2, dk /= 2, dr /= 2, de /= 2) for (let g = 0; g < 5; g++) {
      let moved = false; for (const [a, b, c, e] of [[da, 0, 0, 0], [-da, 0, 0, 0], [0, dk, 0, 0], [0, -dk, 0, 0]].concat(dr ? [[0, 0, dr, 0], [0, 0, -dr, 0], [da, 0, -2 * da, 0], [-da, 0, 2 * da, 0]] : [], de ? [[0, 0, 0, de], [0, 0, 0, -de]] : [])) {
        const n = { y0: q.y0 + a, k: q.k + b, ramp: q.ramp + c, y1: q.y1 + e, slip: q.slip }; if (n.y0 < 0.04 || n.y0 > 0.95 || n.k < 0.6 || n.k > 1.9 || n.ramp < 0 || n.y0 + n.ramp > 1.35 || n.y1 < n.y0 + n.ramp + 0.08) continue;
        const v = gain(tr, n, 4, how); if (v > best + 1e-6) { best = v; q = n; moved = true; break; }
      } if (!moved) break;
    } return Object.assign(q, { g: best });
  }
  const thin = tr => { const o = { w: tr.w, h: tr.h, pairs: tr.pairs, soft: tr.soft, start: [0] }, at = []; for (let g = 0; g < tr.pairs; g++) { for (let i = tr.start[g]; i < tr.start[g + 1]; i += 3) at.push(i); o.start.push(at.length); } for (const k of ["X", "Y", "U", "V", "w0", "pr"]) o[k] = Float64Array.from(at, i => tr[k][i]); o.n = at.length; o.mass = o.pr.reduce((a, b) => a + b, 0); o.base = cost(o, null, 6, o.w0); o.total = o.base.reduce((a, b) => a + b, 0); return o; };
  const some = (tr, test) => { const o = { w: tr.w, h: tr.h, pairs: tr.pairs, soft: tr.soft, start: [0] }, at = []; for (let g = 0; g < tr.pairs; g++) { for (let i = tr.start[g]; i < tr.start[g + 1]; i++) if (test(i)) at.push(i); o.start.push(at.length); } for (const k of ["X", "Y", "U", "V", "w0", "pr"]) o[k] = Float64Array.from(at, i => tr[k][i]); o.n = at.length; o.mass = o.pr.reduce((a, b) => a + b, 0); return o; };
  /* Something near and something far slide apart, each like a plane of its own. How much more would that explain, once p is undone?
     A pulled film leaves nothing for it. In thousandths per track, less what eight more numbers per pair buy anyway. */
  function apart(tr, p) {
    const y = p.y0 + p.ramp / 2, up = some(tr, i => tr.Y[i] < y), low = some(tr, i => tr.Y[i] >= y), a = cost(up, p, 8), b = cost(low, p, 8), c = cost(tr, p, 8); let v = 0, n = 0, m = 0;
    for (let g = 0; g < tr.pairs; g++) { const sum = (t, g) => { let v = 0; for (let i = t.start[g]; i < t.start[g + 1]; i++) v += t.pr[i]; return v; }, nu = sum(up, g), nl = sum(low, g); if (nu < 20 || nl < 20) continue; v += c[g] - a[g] - b[g]; n += nu + nl; m++; } return m < 4 ? null : { more: v / n * 1000, buys: 8 * m / n * 1000 * 0.4 };
  }
  /* The stretch that explains the tracks best, and the same for the two things that could imitate one. p: rows as shares of the height. */
  const FULL = { y1: 2 };
  function guess(few) {
    const cuts = [], fades = [], more = (a, b) => b.g - a.g; for (let y0 = 0.12; y0 < 0.9; y0 += 0.04) for (const k of [0.8, 0.88, 1.1, 1.2, 1.33]) { const p = Object.assign({ y0, k, ramp: 0 }, FULL); cuts.push(Object.assign(p, { g: gain(few, p, 3) })); }
    for (let y0 = 0.1; y0 < 0.75; y0 += 0.065) for (const ramp of [0.14, 0.28, 0.48, 0.8]) for (const k of [1.12, 1.25, 1.42]) if (y0 + ramp < 1.2) { const p = Object.assign({ y0, k, ramp }, FULL); fades.push(Object.assign(p, { g: gain(few, p, 3) })); }
    return [cuts.sort(more), fades.sort(more)];
  }
  K.search = function (tr) {
    const [cuts, fades] = guess(thin(tr)); const cut = climb(tr, cuts[0]), fade = climb(tr, fades[0], { ramp: 0.05 }); let best = fade.g > cut.g + Math.max(1, 0.04 * Math.abs(cut.g)) ? fade : cut;
    // does it stop above the bottom edge?
    { let e = null; for (let y1 = 0.95; y1 > best.y0 + best.ramp + 0.12; y1 -= 0.05) { const p = Object.assign({}, best, { y1 }), g = gain(tr, p, 3); if (!e || g > e.g) e = Object.assign(p, { g }); } if (e && e.g > best.g + Math.max(2, 0.06 * best.g)) { e = climb(tr, e, { y0: 0.01, k: 0.02, y1: 0.02, ramp: best.ramp ? 0.02 : 0 }); if (e.g > best.g + Math.max(3, 0.08 * best.g) && e.y1 < 0.97) best = e; } }
    const side = climb(tr, { y0: best.y0, k: best.k, ramp: best.ramp, y1: best.y1 }, null, 1), near = climb(tr, { y0: best.y0, k: best.k, ramp: best.ramp, y1: best.y1 }, null, 2); let s1 = climb(tr, Object.assign({}, cuts[0], { g: 0 }), null, 1);
    // where in the picture does the agreement come from? Pulled rows are pulled across the whole width.
    const e0 = new Float64Array(tr.n), e1 = new Float64Array(tr.n), cols = new Float64Array(8), much = new Float64Array(8); cost(tr, null, 8, null, 0, e0); const now = cost(tr, best, 8, null, 0, e1); for (let i = 0; i < tr.n; i++) { const c = Math.max(0, Math.min(7, Math.floor((tr.X[i] * tr.h / tr.w + 0.5) * 8))); cols[c] += e0[i] - e1[i]; much[c] += tr.pr[i]; }
    return { best, cut, fade, two: apart(tr, best), side: side.g > s1.g ? side : s1, near, cols: Array.from(cols, v => v / tr.mass * 1000), much: Array.from(much, v => v / tr.mass), each: now.map((v, i) => tr.base[i] - v) };
  };
  /* How far do the points of each band of rows move up and down, compared with what the camera's movement asks for? 1 where nothing was pulled. */
  function profile(tr, p) {
    const ways = [], N = 24, a = new Float64Array(N), b = new Float64Array(N), c = new Float64Array(N), keep = new Float64Array(tr.n); cost(tr, p, 8, keep, 0, null, ways); if (ways.length < tr.pairs) return [];
    ways.forEach((t, g) => { for (let i = tr.start[g]; i < tr.start[g + 1]; i++) {
      const x = tr.X[i], y = (p ? un(tr.Y[i], p) : tr.Y[i]) - 0.5, d = 1 + t[6] * x + t[7] * y, dv = (y + t[3] + t[4] * x + t[5] * y) / d - y, r = Math.min(N - 1, Math.floor((tr.Y[i] + tr.V[i]) / 2 * N)), o = tr.V[i] - tr.Y[i]; if (r < 0) continue; a[r] += keep[i] * o * dv; b[r] += keep[i] * dv * dv; c[r] += keep[i]; } });
    const floor = 4 * tr.soft * tr.soft; return Array.from(a, (v, r) => [(r + 0.5) / N, v / b[r], c[r], b[r]]).filter(q => q[2] > 30 && q[3] > floor * 2);
  }
  /* From which factor on would a stretch that starts at a row have been noticed? Undoing one that was never there makes the tracks disagree. */
  function limits(tr) {
    const few = thin(tr), need = Math.max(5, 20 * tr.misfit), KS = [1.3, 1.2, 1.15, 1.1, 1.08, 1.06, 1.04], out = [], B = 6, m = Math.max(1, Math.floor(tr.pairs / B));
    for (let y0 = 0.1; y0 < 0.89; y0 += 0.03) { let k = 9; for (const f of KS) { const c = cost(few, { y0, k: f, ramp: 0, y1: 2 }, 3); let g = 0, no = 0, n = 0; for (let q = 0; q + m <= tr.pairs; q += m) { let v = 0; for (let i = q; i < q + m; i++) v += few.base[i] - c[i]; g += v; n++; if (v < 0) no++; } if (g / few.mass * 1000 > -need || no < 0.8 * n) break; k = f; } out.push({ y: y0, k }); } return out;
  }
  /* Does the shake go along with a stretch that another ruler has read? 1 yes, -1 no, 0 cannot tell */
  K.weigh = function (tr, p, H) {
    if (Math.hypot(tr.move[0], tr.move[1]) < 0.12) return 0; const q = scale(p, H), c = cost(tr, q, 6), B = 6, m = Math.max(1, Math.floor(tr.pairs / B)); let g = 0, up = 0, n = 0; for (let a = 0; a + m <= tr.pairs; a += m) { let v = 0; for (let i = a; i < a + m; i++) v += tr.base[i] - c[i]; g += v; n++; if (v > 0) up++; }
    const share = g / tr.mass / tr.misfit; return share > 0.02 && up >= 0.8 * n ? 1 : share < -0.02 && up <= 0.2 * n && tr.misfit < 1.7 ? -1 : 0;
  };
  /* tracks → what the shake says, rows in rows of a picture that is H high
       clear   the part below moves up and down as if it were pulled, and nothing else explains that
       sure    and by this factor, from this row
       hint    looks like it, but things at different distances could do the same
       limit   for a number of rows: from which factor on a stretch that starts there would have shown
       why     why there is no reading: none (too few tracks), still, busy (people or things on the move), depth (near and far slide apart), no (nothing found) */
  K.read = function (tr, H) {
    const o = { found: false, clear: false, sure: false, hint: false, limit: null }; if (!tr) return Object.assign(o, { why: "none" }); Object.assign(o, { pairs: tr.pairs, tracks: tr.n, move: tr.move, misfit: tr.misfit }); if (Math.hypot(tr.move[0], tr.move[1]) < 0.12) return Object.assign(o, { why: "still" });
    // a quick look first; what goes along with that stretch is ground as well
    { const few = thin(tr), [c, f] = guess(few), a = climb(few, c[0]), e = climb(few, f[0], { ramp: 0.05 }); ground(tr, [null, e.g > a.g * 1.04 ? e : a]); level(tr); }
    const r = K.search(tr), b = r.best, share = b.g / 1000 / tr.misfit, m = Math.max(1, Math.floor(tr.pairs / 8)), sum = a => a.reduce((p, q) => p + q, 0), part = []; for (let q = 0; q + m <= tr.pairs; q += m) part.push(sum(r.each.slice(q, q + m)));
    // the same at all times, and across the whole width?
    const mean = sum(part) / part.length, z = mean / (Math.sqrt(sum(part.map(v => (v - mean) ** 2)) / Math.max(1, part.length - 1) / part.length) + 1e-9), up = part.filter(v => v > 0).length / part.length, cols = r.cols.filter((v, i) => r.much[i] > 0.02), pro = cols.filter(v => v > 0), even = up >= 0.75 && z > (share > 0.03 ? 1.4 : 2) && pro.length >= 0.6 * cols.length && sum(pro) - sum(cols) < 0.05 * sum(pro) && Math.max(...cols) < 0.65 * sum(pro);
    // what two planes that move by themselves would explain beyond it, and what a start that slips from frame to frame would: with things at different distances, or a filter that follows a body, that is much
    const left = r.two ? Math.max(0, r.two.more - r.two.buys) / Math.max(1e-6, b.g) : null, far = left !== null && left >= 0.45, wild = () => { const more = gain(tr, Object.assign({}, b, { slip: 1 }), 6) - b.g; return more > 0.45 * b.g && more > 2 * tr.pairs / tr.mass * 1000; };
    Object.assign(o, { misfit: tr.misfit, k: b.k, y0: b.y0 * H, ramp: b.ramp * H, y1: Math.min(1, b.y1) * H, gain: b.g, share, z, left });
    if (!(b.k > 1.05 && b.k < 1.85 && b.y0 > 0.17 && b.y0 < 0.72 && share > 0.02)) o.why = tr.misfit > 1.7 ? "busy" : "no";
    else if (b.ramp > 0.25 && b.k > 1.45) o.why = "depth";                                                              // so does a floor when the camera travels: the nearer it is, the further it slides
    else if (r.side.g > 0.3 * b.g || r.near.g > b.g || (r.near.g > 0.9 * b.g && far)) o.why = "depth";
    else if (!even) o.why = "busy";
    else if (wild()) o.why = "depth";
    else if (left !== null && !far && r.near.g <= 0.9 * b.g && share > 0.035 && z > 1.8) o.found = o.clear = o.sure = true;
    else if (!far && left !== null || ((left === null || left < 2.6) && tr.move[1] > 0.6 * tr.move[0])) o.found = o.clear = true;     // moved up and down as much as sideways: things at different distances would have shown sideways
    else { o.why = "depth"; o.hint = share > 0.03; }
    if (!o.found && (share < 0.01 || Math.abs(b.k - 1) < 0.05)) o.limit = limits(tr).map(q => ({ y: q.y * H, k: q.k }));
    o.shape = profile(tr, o.found || o.hint ? b : null).map(q => [q[0] * H, q[1]]); return o;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = AF;
})(typeof globalThis !== "undefined" ? globalThis : this);
