/* Checks on pictures made here, so the right answer is always known. Run: npm test */
const fs = require("fs"), path = require("path"), AF = require("../src/core.js"); for (const n of ["trace", "bend", "lines", "repeat", "shape", "file", "detect"]) require("../src/" + n + ".js");
let failed = 0; const only = process.argv[2];
function ok(name, cond, detail) { console.log((cond ? "ok   " : "FAIL ") + name + (detail ? "  " + detail : "")); if (!cond) failed++; }
function group(name, f) { if (only && !name.includes(only)) return; const t = Date.now(); f(); console.log("     " + name + ", " + ((Date.now() - t) / 1000).toFixed(1) + " s"); }
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, near = (a, b, t) => Math.abs(a / b - 1) <= t, n2 = v => v == null ? "none" : v.toFixed(3);

/* ---- making pictures */
/* clouds of every size plus sensor grain: as much detail as a photo, and nothing regular in it */
function photo(w, h, seed) {
  const R = rng(seed), g = new Float32Array(w * h).fill(128);
  for (const c of [96, 48, 24, 12, 6, 3]) { const m = Math.ceil(w / c) + 2, n = Math.ceil(h / c) + 2, v = Float32Array.from({ length: m * n }, () => R() - 0.5), amp = 9 * Math.pow(c, 0.45); for (let y = 0; y < h; y++) { const b = y / c, j = b | 0, t = b - j; for (let x = 0; x < w; x++) { const a = x / c, i = a | 0, s = a - i, q = j * m + i; g[y * w + x] += amp * ((v[q] * (1 - s) + v[q + 1] * s) * (1 - t) + (v[q + m] * (1 - s) + v[q + m + 1] * s) * t); } } }
  for (let i = 0; i < g.length; i++) g[i] += (R() + R() + R() - 1.5) * 5; return { g, w, h };
}
const cubic = t => { t = Math.abs(t); return t < 1 ? 1.5 * t * t * t - 2.5 * t * t + 1 : t < 2 ? -0.5 * t * t * t + 2.5 * t * t - 4 * t + 2 : 0; }, linear = t => Math.max(0, 1 - Math.abs(t));
/* what the filter does: rows pulled apart, new ones mixed from the old, rounded to whole grey values */
function pull(im, p, kern) {
  const { w, h } = im, q = Object.assign({ y1: 1e6, ramp: 0 }, p), H = Math.round(AF.mapY(h, q)), g = new Uint8Array(w * H);
  for (let y = 0; y < H; y++) { const u = AF.unmapY(y + 0.5, q) - 0.5, a = Math.floor(u) - 1, f = [0, 1, 2, 3].map(i => kern(u - a - i)), r = [0, 1, 2, 3].map(i => Math.max(0, Math.min(h - 1, a + i)) * w); for (let x = 0; x < w; x++) g[y * w + x] = Math.max(0, Math.min(255, Math.round(f[0] * im.g[r[0] + x] + f[1] * im.g[r[1] + x] + f[2] * im.g[r[2] + x] + f[3] * im.g[r[3] + x]))); }
  return { g, w, h: H };
}
/* what a platform does: the whole picture made smaller by averaging */
function shrink(im, s) {
  const W = Math.round(im.w * s), H = Math.round(im.h * s), g = new Uint8Array(W * H), z = 1 / s;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0, n = 0; for (let j = Math.floor(y * z); j < Math.min(im.h, (y + 1) * z); j++) for (let i = Math.floor(x * z); i < Math.min(im.w, (x + 1) * z); i++) { const f = Math.min(j + 1, (y + 1) * z) - Math.max(j, y * z), e = Math.min(i + 1, (x + 1) * z) - Math.max(i, x * z); v += im.g[j * im.w + i] * f * e; n += f * e; } g[y * W + x] = Math.round(v / n); }
  return { g, w: W, h: H };
}
/* a brick wall seen through any mapping: src(x, y) gives the place on the wall; three samples a row keep the joints smooth */
function wall(w, h, P, src, seed) {
  const R = rng(seed), g = new Uint8Array(w * h), shade = Float32Array.from({ length: 4001 }, () => 150 + R() * 40);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (const d of [-0.33, 0, 0.33]) { const [X, u] = src(x, y + 0.5 + d), c = Math.floor(u / P), b = Math.floor((X + (c % 2 ? 3 : 0) * P * 0.5) / (P * 3)); v += (u - c * P < 0.13 * P || (X + (c % 2 ? 1.5 * P : 0)) - b * 3 * P < 0.1 * P ? 95 : shade[(((c * 37 + b * 11) % 4001) + 4001) % 4001]) / 3; } g[y * w + x] = Math.max(0, Math.min(255, Math.round(v + (R() - 0.5) * 12))); }
  return { g, w, h };
}
const run = (im, opt) => AF.detect.run(im.g, im.w, im.h, opt || {}), tell = r => { const v = r.verdict; return v.state + (v.p ? " ×" + n2(v.p.k) + " from " + v.p.y0 + (v.p.ramp ? " fading in over " + v.p.ramp : "") + " by " + v.from.join("+") : ""); };

group("the mapping", () => {
  const p = { y0: 400, y1: 900, k: 1.5 }; ok("rows above the start stay", AF.unmapY(123, p) === 123); ok("rows in the band", Math.abs(AF.unmapY(700, p) - 600) < 1e-9); ok("restored height", Math.abs(AF.restoredHeight(1000, p) - (400 + 500 / 1.5 + 100)) < 1e-9);
  const q = { y0: 300, y1: 1000, k: 1.5, ramp: 250 }; let worst = 0, sum = 0; for (let y = 0; y <= 1100; y += 7) worst = Math.max(worst, Math.abs(AF.mapY(AF.unmapY(y, q), q) - y)); ok("a fade there and back", worst < 1e-6); for (let y = 0; y < 1100; y++) sum += 1 / AF.scaleAt(y + 0.5, q); ok("a fade is the integral of 1 / factor", Math.abs(sum - AF.unmapY(1100, q)) < 0.05);
  const c = { y0: 200, y1: 1000, k: 1.5, ramp: 300, curve: [[200, 1], [500, 1.5], [760, 1.3], [1000, 1]] }; worst = sum = 0; for (let y = 0; y <= 1100; y += 7) worst = Math.max(worst, Math.abs(AF.mapY(AF.unmapY(y, c), c) - y)); for (let y = 0; y < 11000; y++) sum += 0.1 / AF.scaleAt((y + 0.5) / 10, c); ok("a free curve there and back", worst < 1e-6); ok("a free curve is the integral of 1 / factor", Math.abs(sum - AF.unmapY(1100, c)) < 0.01);
  const d = Object.assign({}, q, { curve: [[300, 1], [550, 1.5], [1000, 1.5]] }); worst = 0; for (let y = 0; y <= 1100; y += 7) worst = Math.max(worst, Math.abs(AF.unmapY(y, d) - AF.unmapY(y, q))); ok("a fade written as a curve is the same fade", worst < 1e-9); ok("drawn at half the size", Math.abs(AF.unmapY(700, c) / 2 - AF.unmapY(350, AF.zoom(c, 0.5))) < 1e-9); ok("with another factor and back", Math.abs(AF.unmapY(900, AF.withK(AF.withK(c, 1.2), 1.5)) - AF.unmapY(900, c)) < 1e-9);
});
group("shapes and bodies", () => {
  const p = { y0: 300, y1: 1000, k: 1.4 }; ok("a square in the band", Math.abs(AF.kFromBox({ x: 10, y: 400, w: 50, h: 70 }, p, 1).k - 1.4) < 1e-9); ok("a square across the start", Math.abs(AF.kFromBox({ x: 10, y: 280, w: 50, h: 20 + 30 * 1.4 }, p, 1).k - 1.4) < 1e-6); ok("a square above the start says nothing about the legs", AF.kFromBox({ x: 10, y: 100, w: 50, h: 50 }, p, 1).k === null);
  const q = { y0: 300, y1: 1000, k: 1.4, kx: 0.9 }; ok("a circle above the start measures a sideways squeeze", Math.abs(AF.kxFromBox({ x: 50, y: 100, w: 90, h: 100 }, q, 1).kx - 0.9) < 1e-9); ok("a square in the band with that squeeze", Math.abs(AF.kFromBox({ x: 10, y: 400, w: 45, h: 70 }, q, 1).k - 1.4) < 1e-9);
  const f = { y0: 300, y1: 5000, k: 1.5, ramp: 250 }; ok("a square across a fade", Math.abs(AF.kFromBox({ x: 100, y: 260, w: 120, h: AF.mapY(380, f) - 260 }, f, 1).k - 1.5) < 0.005);
  const r = AF.PRIORS.knee.p50, st = y => y <= 380 ? y : 380 + (y - 380) * 1.5; ok("an average body, pulled, gives the factor back", Math.abs(AF.bodyEstimate(st(100), st(700 - r * 600), st(700), { y0: 380, y1: 2000, k: 1 }, "knee").k50 - 1.5) < 0.01);
});
group("framing by hand", () => {
  const w = 420, h = 520, R = rng(4), d = new Uint8ClampedArray(w * h * 4), put = (hit, col) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (const u of [0.25, 0.75]) for (const v of [0.25, 0.75]) a += hit(x + u, y + v) / 4; if (a) for (let c = 0; c < 3; c++) d[(y * w + x) * 4 + c] = d[(y * w + x) * 4 + c] * (1 - a) + col[c] * a; } };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) d[(y * w + x) * 4 + c] = [168, 140, 108][c] + (((x >> 5) + (y >> 5)) & 1 ? 14 : 0);
  put((x, y) => +(((x - 118) / 62) ** 2 + ((y - 211) / 9) ** 2 < 1), [95, 80, 62]); put((x, y) => +(((x - 110) / 60) ** 2 + ((y - 130) / 81) ** 2 < 1), [186, 86, 52]); put((x, y) => +(x > 240 && x < 330 && y > 300 && y < 300 + 90 * 1.35), [236, 234, 228]); for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] += (R() + R() + R() - 1.5) * 9;
  const e = AF.shape.ellipse({ d, w, h }, { x: 45, y: 57, w: 126, h: 150 }), q = AF.shape.rect({ d, w, h }, { x: 246, y: 293, w: 80, h: 136 }); ok("a ball on its own shadow, framed 8 px off", e && near(e.h / e.w, 1.35, 0.006), e && "ratio " + n2(e.h / e.w) + ", true 1.350"); ok("a square framed 7 px off", q && near(q.h / q.w, 1.35, 0.006), q && "ratio " + n2(q.h / q.w) + ", true 1.350");
});
group("pixel trace", () => {
  for (const [k, y0, kern, name] of [[1.12, 470, cubic, "cubic"], [1.31, 520, linear, "linear"], [1.62, 430, cubic, "cubic"]]) { const r = run(pull(photo(700, 1000, Math.round(k * 100)), { y0, k }, kern)), v = r.verdict; ok("×" + k + " from row " + y0 + ", " + name, v.state === "stretched" && near(v.p.k, k, 0.01) && Math.abs(v.p.y0 - y0) <= 14 && !v.p.ramp, tell(r)); }
  { const r = run(pull(photo(700, 1000, 21), { y0: 380, k: 1.35, ramp: 320 }, cubic)), v = r.verdict; ok("×1.35 fading in over 320 rows from 380", v.state === "stretched" && near(v.p.k, 1.35, 0.02) && v.p.ramp > 120 && Math.abs(v.p.y0 + v.p.ramp / 2 - 540) < 90, tell(r)); }
  const off = (r, p, h) => r.verdict.p ? AF.apart(r.verdict.p, p, h) / h : 1, bent = (name, curve, seed) => { const p = { y0: curve[0][0], y1: curve[curve.length - 1][0], k: Math.max(...curve.map(q => q[1])), ramp: 0, curve }, im = pull(photo(700, 1000, seed), p, cubic), r = run(im), e = off(r, p, im.h); ok(name, r.verdict.state === "stretched" && e < 0.01, tell(r) + ", rows off by " + (100 * e).toFixed(2) + "% of the height at most"); };
  bent("a factor that grows all the way down to ×1.45", [[300, 1], [1400, 1.5]], 22); bent("a factor that rises to ×1.4 and falls back", [[330, 1], [450, 1.2], [600, 1.37], [720, 1.4], [850, 1.34], [1000, 1.18], [1130, 1]], 23);
  for (const s of [31, 32, 33]) { const im = photo(700, 1000, s), r = run(pull(im, { y0: 500, k: 1 }, cubic)); ok("untouched picture " + s, r.verdict.state !== "stretched", tell(r)); }
  { const im = photo(700, 1000, 51), sky = x => { for (let y = 0; y < 420; y++) for (let i = 0; i < 700; i++) x.g[y * 700 + i] = 236 - y * 0.02; return x; }, a = run(pull(im, { y0: 0, k: 1.27 }, cubic)), b = run(pull(sky(photo(700, 1000, 52)), { y0: 0, k: 1.27 }, cubic)); ok("the whole picture made taller is not called a leg filter", a.verdict.state === "unknown" && near(a.verdict.whole || 0, 1.27, 0.01), "whole ×" + n2(a.verdict.whole)); ok("nor when its upper part is a smooth sky: the start is left open", b.verdict.state === "unknown" && b.verdict.why === "blind" && near(b.verdict.p.k, 1.27, 0.01), tell(b) + " " + b.verdict.why); }
  { const r = run(shrink(pull(photo(900, 1200, 41), { y0: 600, k: 1.4 }, cubic), 0.62)); ok("resized afterwards: says it cannot tell instead of guessing", r.verdict.state === "unknown", tell(r)); }
});
group("even patterns", () => {
  const W = 560, H = 1150, see = im => { const F = AF.repeat.find(im.g, im.w, im.h), r = AF.repeat.solve(F); r.F = F; return r; }, say = r => r.found ? "×" + n2(r.k) + " from " + Math.round(r.y0) + " over " + Math.round(r.ramp) : "none";
  const flat = (x, y) => [x, y], cut = { y0: 560, y1: 1e6, k: 1.3, ramp: 0 }, fade = { y0: 400, y1: 1e6, k: 1.3, ramp: 340 }; let r = see(wall(W, H, 19, (x, y) => [x, AF.unmapY(y, cut)], 3)); ok("bricks, ×1.3 from 560", r.found && near(r.k, 1.3, 0.02) && Math.abs(r.y0 + r.ramp / 2 - 560) < 14, say(r));
  r = see(wall(W, H, 19, (x, y) => [x, AF.unmapY(y, fade)], 5)); ok("bricks, ×1.3 fading in from 400 over 340", r.found && near(r.k, 1.3, 0.05) && r.ramp > 150 && Math.abs(r.y0 + r.ramp / 2 - 570) < 70, say(r));
  { const im = wall(W, H, 19, (x, y) => [x, AF.unmapY(y, { y0: 420, y1: 1e6, k: 1.6, ramp: 420 })], 13), R = rng(8); for (let y = 690; y < H; y++) for (let x = 0; x < W; x++) im.g[y * W + x] = 140 + (R() - 0.5) * 12; const q = run(im).verdict; ok("a wall that ends while the factor still grows: at least that much", q.state === "stretched" && q.least && q.p.k < 1.62 && q.p.k > 1.12, q.p && "at least ×" + n2(q.p.k) + ", true 1.6 further down"); }
  r = see(wall(W, H, 19, flat, 7)); const lim = r.found ? [] : AF.repeat.limits(r.F).filter(q => q.y > 0.3 * H && q.y < 0.7 * H); ok("untouched bricks: nothing found, and proof that nothing starts in the middle", !r.found && lim.length > 3 && lim.filter(q => q.k <= 1.08).length > 0.9 * lim.length, say(r) + ", " + lim.filter(q => q.k <= 1.08).length + " of " + lim.length + " rows cleared");
  const yv = -2600, D = H / 2 - yv, tilt = (x, y) => [280 + (x - 280) * D / (y - yv), 4000 - D * D / (y - yv)]; r = see(wall(W, H, 21, tilt, 9)); ok("the camera tilted up at an untouched wall is not a filter", !r.found, say(r));
  r = see(wall(W, H, 21, (x, y) => tilt(x, AF.unmapY(y, cut)), 11)); ok("tilted camera and a filter: the filter is still found", r.found && near(r.k, 1.3, 0.05) && Math.abs(r.y0 + r.ramp / 2 - 560) < 40, say(r));
});
group("straight lines", () => {
  const draw = p => { const w = 800, h = 1100, R = rng(6), g = new Uint8Array(w * h); for (let y = 0; y < h; y++) { const u = p ? AF.unmapY(y + 0.5, p) : y + 0.5, a = 90 + 0.32 * u, b = 640 - 0.21 * u; for (let x = 0; x < w; x++) { const c = t => Math.max(0, Math.min(1, t)), f = c(x + 0.5 - a) * c(a + 60 - x) + c(x + 0.5 - b) * c(b + 45 - x); g[y * w + x] = 90 + 95 * Math.min(1, f) + (R() + R() - 1) * 7; } } return AF.lines.find(g, w, h); }, longest = F => { let b = 0; F.list.forEach((c, i) => { if (c.bot - c.top > F.list[b].bot - F.list[b].top) b = i; }); return [b]; };
  const p = { y0: 480, y1: 1e6, k: 1.28, ramp: 0 }; let F = draw(p), f = AF.lines.fit(F, longest(F)); ok("one bent line gives factor and start", f && f.k && near(f.k, 1.28, 0.02) && Math.abs(f.y0 + f.ramp / 2 - 480) < 20, f && "×" + n2(f.k) + " from " + Math.round(f.y0)); ok("the bent lines agree with the right stretch and not with its opposite", AF.lines.weigh(F, { y0: 480, y1: F.h * F.scale, k: 1.28, ramp: 0, kx: 1 }).v > 5 && AF.lines.weigh(F, { y0: 480, y1: F.h * F.scale, k: 0.8, ramp: 0, kx: 1 }).v < 0);
  F = draw(null); f = AF.lines.fit(F, longest(F)); ok("a straight line says so, and how much it would have noticed", f && f.straight && f.limit <= 1.12, f && "would notice ×" + f.limit);
});
group("the file's own record", () => {
  const Z = AF.fileInfo, STD = [16, 11, 12, 14, 12, 10, 16, 14, 13, 14, 18, 17, 16, 19, 24, 40, 26, 24, 22, 22, 24, 49, 35, 37, 29, 40, 58, 51, 61, 60, 57, 51, 56, 55, 64, 72, 92, 78, 64, 68, 87, 69, 55, 56, 80, 109, 81, 87, 95, 98, 103, 104, 103, 62, 77, 113, 121, 112, 100, 120, 92, 101, 103, 99], jpeg = (q, soft) => { const s = q < 50 ? 5000 / q : 200 - 2 * q, exif = [...Buffer.from("Exif\0\0")].concat([0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x31, 1, 2, 0, soft.length + 1, 0, 0, 0, 26, 0, 0, 0, 0, 0, 0, 0], [...Buffer.from(soft + "\0")]), seg = (m, b) => [0xff, m, (b.length + 2) >> 8, (b.length + 2) & 255, ...b]; return new Uint8Array([0xff, 0xd8, ...seg(0xe1, exif), ...seg(0xdb, [0, ...STD.map(v => Math.max(1, Math.min(255, Math.floor((v * s + 50) / 100))))]), ...seg(0xc0, [8, 4, 176, 3, 132, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]), 0xff, 0xda, 0, 0]); };
  for (const q of [45, 72, 88, 95]) { const i = Z(jpeg(q, "TestCam 1.0")); ok("save quality " + q, i.quality === q && i.w === 900 && i.h === 1200, "read " + i.quality); } const i = Z(jpeg(90, "Adobe Photoshop 25.0")); ok("names the program, and knows it can retouch", i.software === "Adobe Photoshop 25.0" && i.retouch); ok("a camera's own program is not a retoucher", !Z(jpeg(90, "HDR+ 1.0")).retouch); ok("no file, no crash", Z(new Uint8Array(5)).type === "");
});
group("the built page", () => { const page = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8"), stale = ["core.js", "trace.js", "bend.js", "lines.js", "repeat.js", "shape.js", "file.js", "detect.js", "worker.js", "app.js", "style.css"].filter(n => !page.includes(fs.readFileSync(path.join(__dirname, "..", "src", n), "utf8"))); ok("index.html holds the current sources", !stale.length, stale.length ? "stale: " + stale.join(", ") + ", run python3 build.py" : ""); ok("index.html loads nothing from elsewhere", !/(src|href)="https?:(?!\/\/github\.com\/songj33)|url\(["']?https?:|@import/.test(page)); });
console.log(failed ? "\n" + failed + " failed" : "\nall passed"); process.exit(failed ? 1 : 0);
