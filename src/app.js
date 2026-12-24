/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
(() => {
  "use strict";
  const AF = window.AF, $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fx = (v, d = 2) => (v == null || !isFinite(v) ? "–" : v.toFixed(d));
  const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), still = matchMedia("(prefers-reduced-motion: reduce)");
  const PENCIL = "#3f6dff", RUBBER = [240, 166, 173], PALE = [255, 244, 244], INK = "#24151a", NUM = 'Digits, "Arial Narrow", "PingFang SC", "Microsoft YaHei", sans-serif';

  /* All positions are rows and columns of the picture itself, at its own resolution. */
  const S = {
    kind: "none", name: "还原尺", info: null, demo: false,
    full: null, FW: 0, FH: 0, crop: null, W: 0, H: 0,            // the source, and the part of it being measured
    pic: document.createElement("canvas"), ps: 1,                 // a smaller copy for the screen
    p: { y0: 0, y1: 0, k: 1, ramp: 0, kx: 1 }, by: "none",        // the stretch to undo, and where its numbers come from
    all: {}, steps: null, pieces: null, against: null, mine: [], seq: 0,
    view: "both", sc: 1, tool: null, draft: null, picked: [], near: -1, drag: null, eye: null, mark: null, tween: 0, moving: null, rec: null,
    watch: false, seen: 0                                         // a film is being read frame by frame, and how many it has been
  };

  /* ------------------------------------------------------------ the measuring worker */
  const labor = { w: null, job: 0, due: 0 };
  function ask(m, move) { if (labor.w) labor.w.postMessage(Object.assign({ job: labor.job }, m), move || []); }
  function hire() {
    if (labor.w) labor.w.terminate(); labor.job++; labor.due = 0;
    const url = URL.createObjectURL(new Blob([$("engine").textContent, "\n", $("labor").textContent], { type: "text/javascript" }));
    labor.w = new Worker(url); labor.w.onmessage = e => { if (e.data.job === labor.job) heard(e.data); }; labor.w.onerror = e => { e.preventDefault(); heard({ step: "error", message: e.message }); }; setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const grey = d => { const g = new Uint8Array(d.length >> 2); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (77 * d[j] + 150 * d[j + 1] + 29 * d[j + 2] + 128) >> 8; return g; }, rest = ms => new Promise(r => setTimeout(r, ms || 0));
  /* Hand the picture over as grey rows, unscaled: any resize would wipe out the pixel trace. */
  async function measure() {
    if (!S.W) return; if (S.rec) S.rec(); hire(); settled(); const job = labor.job, c = document.createElement("canvas"), T = 384, o = S.crop || { x: 0, y: 0 };
    S.all = {}; S.pieces = S.against = null; S.steps = S.kind === "video" ? ["trace", "shake", "lines", "repeat"] : ["trace", "lines", "repeat"]; S.seen = 0; S.watch = S.kind === "video"; tools(); if (S.by !== "hand") { S.by = "none"; S.p.k = S.p.kx = 1; S.p.ramp = 0; }
    refresh(); c.width = S.W; c.height = Math.min(T, S.H); const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingEnabled = false; ask({ do: "open", w: S.W, h: S.H });
    for (let y = 0; y < S.H; y += T) {
      const h = Math.min(T, S.H - y); x.drawImage(S.full, o.x, o.y + y, S.W, h, 0, 0, S.W, h);
      const g = grey(x.getImageData(0, 0, S.W, h).data); ask({ do: "rows", y, g: g.buffer }, [g.buffer]); await rest(); if (job !== labor.job) return;
    }
    if (S.kind === "video") { try { await watch(job); } catch (e) { S.watch = false; tools(); } if (job !== labor.job) return; }
    ask({ do: "run", opt: { video: S.kind === "video", quality: S.info ? S.info.quality : 0 } });
  }
  /* One frame of a film has lost most of the pixel trace, but the filter leaves it at the same rows again and again; and how the
     picture shakes can only be seen in many. Let the film run for some seconds and hand over what can be caught: the first frames
     at their own resolution for the pixels, all of them small for the shake. Where it may not play by itself, step through it. */
  async function watch(job) {
    const o = S.crop || { x: 0, y: 0 }, W = Math.min(S.W, Math.max(480, Math.round(2.4e6 / S.H))), left = o.x + ((S.W - W) >> 1), c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }), z = Math.min(1, 540 / Math.min(S.W, S.H)), sw = Math.round(S.W * z), sh = Math.round(S.H * z), d = document.createElement("canvas"), xs = d.getContext("2d", { willReadFrequently: true }), WANT = 90, LONG = 6.4, end = isFinite(film.duration) ? film.duration : 1e9, home = film.currentTime, from = clamp(home, 0, Math.max(0, end - LONG - 0.2)), had = new Set(); let n = 0, last = from;
    c.width = W; c.height = S.H; d.width = sw; d.height = sh; xs.imageSmoothingQuality = z < 0.45 ? "medium" : "low"; S.watch = true; tools(); const mine = () => job === labor.job, late = performance.now() + 14000;
    const seek = t => new Promise(r => { const done = () => { clearTimeout(id); film.removeEventListener("seeked", done); r(); }, id = setTimeout(done, 1500); film.addEventListener("seeked", done); film.currentTime = t; });
    const grab = t => {
      if (had.has(t)) return; had.add(t); last = Math.max(last, t); xs.drawImage(film, o.x, o.y, S.W, S.H, 0, 0, sw, sh); const s = grey(xs.getImageData(0, 0, sw, sh).data), m = { do: "frame", t, w: W, sw, sh, s: s.buffer }, move = [m.s]; labor.due++;
      if (n < WANT) { n++; x.drawImage(film, left, o.y, W, S.H, 0, 0, W, S.H); m.g = grey(x.getImageData(0, 0, W, S.H).data).buffer; move.push(m.g); } ask(m, move);
    };
    try {
      if (Math.abs(from - home) > 0.02) await seek(from);
      const done = () => !mine() || (n >= WANT && last - from > LONG) || document.hidden || performance.now() > late; // a short film runs up to three times: a slow computer misses frames, and other ones each time
      for (let turn = 0; turn < 3 && (!turn || n < 0.7 * WANT) && !done() && film.requestVideoFrameCallback; turn++) {
        if (turn) await seek(from); if (!mine() || !await film.play().then(() => true, () => false)) break;
        await new Promise(r => { const stop = () => done() || film.ended || film.paused, id = setInterval(() => { if (stop()) { clearInterval(id); r(); } }, 120), next = (now, m) => { if (stop()) return; if (labor.due < 3) grab(m.mediaTime); film.requestVideoFrameCallback(next); }; film.requestVideoFrameCallback(next); });
      }
      if (!mine()) return; film.pause();
      if (n < 24) for (let t = film.currentTime; n < 48 && t < end && performance.now() < late + 6000; t += 1 / 30) { await seek(t); if (!mine()) return; grab(t); while (labor.due > 2 && mine()) await rest(4); }
      if (mine()) await seek(home);
    } catch (e) { /* then there is only the frame that stands still */ } finally { if (mine()) { S.watch = false; tools(); } }
  }
  /* no playing or seeking by hand while the film is being read or recorded */
  function tools() { for (const id of ["playBtn", "seek", "againBtn"]) $(id).disabled = S.watch || !!S.rec; $("saveVid").disabled = S.watch; if (S.kind === "video") bar(); }
  function heard(m) {
    if (m.step === "frame") { labor.due--; S.seen = m.n; if (S.steps && m.n % 10 === 1) $("sub").textContent = verdict().t; return; }
    if (m.step === "error") { if (S.steps) { S.steps = null; hint("量的时候出错了：" + (m.message || "不明原因") + "。可以手动调，或者换一张图。", true); refresh(); } return; }
    if (m.step === "line") return lineDone(m);
    if (m.step === "done") { S.pieces = m.pieces; S.against = m.against; S.steps = null; settle(); return; }
    Object.assign(S.all, m.all); if (S.steps) S.steps = S.steps.filter(s => s !== m.step); const v = S.all.verdict; if (v && v.state === "stretched" && S.by !== "hand" && S.by !== "auto") use(v.p, "auto"); else refresh();
  }
  /* everything has been measured */
  function settle() {
    const v = S.all.verdict; if (v && S.by !== "hand") { if (v.state === "stretched") use(v.p, "auto"); else if (S.by === "auto") use(blank(), "none"); }
    refresh(); if (S.tool === "line") hint(S.pieces.length ? LINE1 : "这张图里没有够长的斜线。", !S.pieces.length);
  }
  const blank = () => ({ y0: Math.round(S.H * 0.45), y1: S.H, k: 1, ramp: 0, kx: 1 });

  /* ------------------------------------------------------------ setting the stretch */
  function use(p, by) {
    const q = { y0: clamp(Math.round(p.y0), 1, S.H - 8), y1: clamp(Math.round(p.y1 || S.H), 1, S.H), k: clamp(p.k, 0.5, 3), ramp: Math.max(0, Math.round(p.ramp || 0)), kx: clamp(p.kx || S.p.kx || 1, 0.5, 1.6) };
    q.y1 = Math.max(q.y1, q.y0 + 8); q.ramp = Math.min(q.ramp, q.y1 - q.y0); if (p.curve) q.curve = p.curve; const from = drawn().k, far = Math.abs(from - q.k) > 0.02; settled(); S.by = by; S.p = q;
    if (far && !still.matches) { // let the rubber move to its new length; the words and numbers have the new value at once
      const t0 = performance.now(), go = t => { const u = clamp((t - t0) / 520, 0, 1); S.moving = u < 1 ? from + (q.k - from) * (1 - Math.pow(1 - u, 3)) : null; paint(); if (u < 1) S.tween = requestAnimationFrame(go); };
      S.moving = from; S.tween = requestAnimationFrame(go);
    }
    refresh();
  }
  /* the stretch as it is drawn at this moment, on its way to S.p */
  const drawn = () => S.moving == null ? S.p : AF.withK(S.p, S.moving), settled = () => { cancelAnimationFrame(S.tween); S.moving = null; };
  /* a change made by hand; a free curve keeps its shape as far as it can */
  function set(o) { settled(); const q = Object.assign(S.p.curve && "y0" in o ? AF.startAt(S.p, clamp(Math.round(o.y0), 1, S.p.y1 - 60)) : "k" in o ? AF.withK(S.p, clamp(o.k, 0.5, 3)) : Object.assign({}, S.p, o)); if ("ramp" in o || ("y1" in o && !("y0" in o))) delete q.curve; q.y0 = clamp(Math.round(q.y0), 1, S.H - 8); q.y1 = clamp(Math.round(q.y1), q.y0 + 8, S.H); q.ramp = clamp(Math.round(q.ramp), 0, q.y1 - q.y0); q.k = clamp(q.k, 0.5, 3); q.kx = clamp(q.kx, 0.5, 1.6); S.p = q; const e = S.mine.find(m => m.id === S.by); if (e && !("k" in o) && !("kx" in o)) { work(e); if (e.k != null) S.p[e.across ? "kx" : "k"] = e.k; } else S.by = "hand"; refresh(); }

  /* ------------------------------------------------------------ drawing */
  /* Draw part o of img with the stretch p undone, s output pixels per source pixel. */
  function restore(x, img, o, p, s) {
    const cw = o.w / p.kx * s, r = p.curve ? p.y1 - p.y0 : clamp(p.ramp, 0, p.y1 - p.y0), cut = [0, p.y0]; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    for (let y = p.y0 + Math.max(2, r / 90); y < p.y0 + r; y += Math.max(2, r / 90)) cut.push(y); cut.push(p.y0 + r, p.y1, o.h);
    for (let i = 1; i < cut.length; i++) { const a = cut[i - 1], b = Math.min(o.h, cut[i]); if (b - a < 0.01) continue; const u = AF.unmapY(a, p) * s, v = AF.unmapY(b, p) * s; x.drawImage(img, o.x, o.y + a, o.w, b - a, 0, u, cw, v - u + (b < o.h ? 0.7 : 0)); }
  }
  const scaled = (p, s) => { const q = AF.zoom(p, s), c = q.curve; q.y0 = Math.round(q.y0); q.y1 = p.y1 >= S.H ? S.pic.height : Math.round(q.y1); if (c) { c[0][0] = q.y0; c[c.length - 1][0] = q.y1; } return q; };
  function fit() {
    if (!S.W) return; const room = $("views").clientWidth, tw = S.view !== "both" ? 46 : room < 560 ? 70 : room < 900 ? 104 : 148, max = clamp(innerHeight - 330, 360, 900), rw = S.W / S.p.kx;
    S.tw = tw; S.sc = Math.min(3, S.view === "both" ? Math.min((room - tw) / (S.W + rw), max / S.H) : Math.min((room - tw) / (S.view === "after" ? rw : S.W), max * 1.5 / S.H));
  }
  function sheet(c, w, h) { const d = Math.min(2, window.devicePixelRatio || 1), W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d)); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } c.style.width = w + "px"; c.style.height = h + "px"; const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return x; }
  function paint() {
    if (!S.W) return; fit(); const b = $("before"), a = $("after"), w = S.W * S.sc, h = S.H * S.sc, P = drawn(), p = scaled(P, S.ps);
    $("picA").hidden = S.view === "after"; $("picB").hidden = S.view === "before";
    if (S.view !== "after") { if (b.width !== S.pic.width || b.height !== S.pic.height) { b.width = S.pic.width; b.height = S.pic.height; } b.getContext("2d").drawImage(S.pic, 0, 0); b.style.width = w + "px"; b.style.height = h + "px"; over(); }
    if (S.view !== "before") { const aw = Math.max(1, Math.round(S.pic.width / p.kx)), ah = Math.max(1, Math.round(AF.unmapY(S.pic.height, p))); if (a.width !== aw || a.height !== ah) { a.width = aw; a.height = ah; } restore(a.getContext("2d"), S.pic, { x: 0, y: 0, w: S.pic.width, h: S.pic.height }, p, 1); a.style.width = w / P.kx + "px"; a.style.height = AF.unmapY(S.H, P) * S.sc + "px"; }
    tape(sheet($("tape"), S.tw, h), S.tw, S.sc, S.view); $("legs").style.setProperty("--k", P.k); const seen = S.by !== "none" || (S.all.verdict && S.all.verdict.state === "clean"); $("legs").children[0].textContent = $("legs").children[1].textContent = seen ? fx(P.k) : "?"; if (document.activeElement !== $("kRange") || S.by !== "hand") $("kRange").value = P.k;
  }
  const mix = (a, b, t) => "rgb(" + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join() + ")";
  /* The rubber ruler. Its marks are one true length apart: even beside the restored picture, pulled
     apart beside the original wherever the filter pulled it, and there the rubber turns pale. */
  function tape(x, w, sc, view, bare) {
    const p = drawn(), H = S.H * sc, R = AF.unmapY(S.H, p) * sc, both = view === "both", rl = both ? Math.round(clamp(w * 0.32, 25, 48)) : w, xr = w - rl, small = w < 130, top = [20, 50, 100, 200, 250, 500, 1000, 2000].find(s => s * sc >= (small ? 30 : 40)) || 2000, sub = top % 250 === 0 && top !== 1000 && top !== 2000 ? 5 : top === 20 ? 4 : 5;
    const bar = (X, L, map) => { for (let y = 0; y < L; y += 2) { const s = map ? AF.scaleAt((y + 1) / sc, p) : 1; x.fillStyle = s >= 1 ? mix(RUBBER, PALE, clamp((s - 1) / 0.55, 0, 1)) : mix(RUBBER, [170, 84, 98], clamp((1 - s) / 0.35, 0, 1)); x.fillRect(X, y, rl, Math.min(2.6, L - y)); } };
    if (view !== "after") bar(0, H, true); if (view !== "before") bar(xr, R, false);
    if (both) { x.fillStyle = "rgba(240,166,173,.07)"; x.beginPath(); x.moveTo(rl, 0); x.lineTo(xr, 0); x.lineTo(xr, R); x.bezierCurveTo((rl + xr) / 2, R, (rl + xr) / 2, H, rl, H); x.fill(); }
    x.font = "700 " + (small ? 13 : 14) + "px " + NUM; x.textBaseline = "middle"; const end = AF.unmapY(S.H, p), held = bare ? [] : grips().map(g => g[0] * sc);
    for (let i = 1, v = top / sub; v < end; i++, v = i * top / sub) {
      const big = i % sub === 0, yl = AF.mapY(v, p) * sc, yr = v * sc, t = small ? (big ? 0 : 4) : big ? rl * 0.29 : rl * 0.17; x.strokeStyle = INK; x.lineWidth = big ? 1.6 : 1;
      if (view !== "after" && yl < H - 1) { x.beginPath(); x.moveTo(rl, yl); x.lineTo(rl - t, yl); x.stroke(); } if (view !== "before" && yr < R - 1) { x.beginPath(); x.moveTo(xr, yr); x.lineTo(xr + t, yr); x.stroke(); }
      if (!big) continue; x.fillStyle = INK; const n = String(Math.round(v)); if (view !== "after" && yl < H - 7 && yl > 7 && !held.some(q => Math.abs(q - yl) < 14)) { x.textAlign = small ? "center" : "right"; x.fillText(n, small ? rl / 2 : rl - t - 3, yl + 0.5); } if (view !== "before" && yr < R - 7 && yr > 7) { x.textAlign = small ? "center" : "left"; x.fillText(n, small ? xr + rl / 2 : xr + t + 3, yr + 0.5); }
      if (both) { const off = Math.abs(yl - yr); x.strokeStyle = "rgba(240,166,173," + (off < 0.6 ? 0.28 : 0.85) + ")"; x.lineWidth = off < 0.6 ? 1 : 1.4; x.beginPath(); x.moveTo(rl, yl); x.bezierCurveTo((rl + xr) / 2, yl, (rl + xr) / 2, yr, xr, yr); x.stroke(); }
    }
    if (view === "after" || bare) return; // grips, in pencil blue
    for (const [y, solid] of grips()) { const q = Math.min(y * sc, H - 8); x.fillStyle = solid ? PENCIL : "#fff"; x.strokeStyle = solid ? "#fff" : PENCIL; x.lineWidth = 2; x.beginPath(); x.moveTo(0, q); x.lineTo(8, q - 7); x.lineTo(20, q - 7); x.lineTo(20, q + 7); x.lineTo(8, q + 7); x.closePath(); x.fill(); x.stroke(); }
  }
  const grips = () => { const p = S.p, g = [[p.y0, true, "y0"]]; if (p.ramp > 0) g.push([p.y0 + p.ramp, false, "ramp"]); if (p.y1 < S.H) g.push([p.y1, false, "y1"]); return g; };

  /* what is drawn on top of the original */
  function over() {
    const x = sheet($("over"), S.W * S.sc, S.H * S.sc), s = S.sc, W = S.W * s, H = S.H * s, p = S.p; x.lineJoin = x.lineCap = "round";
    const line = (f, w, col, dash) => { x.setLineDash(dash || []); x.strokeStyle = "rgba(255,255,255,.85)"; x.lineWidth = w + 2.4; x.beginPath(); f(); x.stroke(); x.strokeStyle = col || PENCIL; x.lineWidth = w; x.beginPath(); f(); x.stroke(); x.setLineDash([]); };
    const tag = (t, X, Y, right) => { x.font = "600 13px " + NUM; const w = x.measureText(t).width + 14, a = clamp(right ? X - w : X, 2, Math.max(2, W - w - 2)), b = clamp(Y, 12, H - 12); x.fillStyle = PENCIL; x.beginPath(); x.roundRect(a, b - 11, w, 22, 5); x.fill(); x.fillStyle = "#fff"; x.textAlign = "left"; x.textBaseline = "middle"; x.fillText(t, a + 7, b + 0.5); };
    const run = q => { x.moveTo(q[0] * s, q[1] * s); for (let i = 2; i < q.length; i += 2) x.lineTo(q[i] * s, q[i + 1] * s); }, box = b => { if (b.shape === "ellipse") x.ellipse((b.x + b.w / 2) * s, (b.y + b.h / 2) * s, b.w * s / 2, b.h * s / 2, 0, 0, 7); else x.rect(b.x * s, b.y * s, b.w * s, b.h * s); }, seg = g => { const X = g.x * s; x.moveTo(X - 7, g.a * s); x.lineTo(X + 7, g.a * s); x.moveTo(X, g.a * s); x.lineTo(X, g.b * s); x.moveTo(X - 7, g.b * s); x.lineTo(X + 7, g.b * s); };
    const R = S.all.repeat, m = S.mark;
    if (m === "repeat" && R && R.show) for (const c of R.show) line(() => { for (const y of c.ys) { x.moveTo(c.x0 * s, y * s); x.lineTo(Math.max(c.x0 * s + 9, c.x1 * s), y * s); } }, 1.6);
    if (m === "lines" && S.pieces && S.against) S.pieces.forEach((q, i) => { const v = S.against[i]; if (Math.abs(v) > 1.5) line(() => run(q), 2.2, v > 0 ? PENCIL : "#ff5a3c"); });
    if (S.tool === "line" && S.pieces) S.pieces.forEach((q, i) => { const on = S.picked.includes(i); line(() => run(q), on ? 3.4 : i === S.near ? 3 : 1.1, on || i === S.near ? PENCIL : "rgba(63,109,255,.8)"); });
    for (const e of S.mine) { const on = S.by === e.id || m === e.id; if (S.tool && !on) continue; const w = on ? 2.6 : 1.5; if (e.kind === "box") line(() => box(e.box), w); else if (e.kind === "gap") line(() => { seg(e.A); seg(e.B); }, w); else if (e.kind === "line") e.runs.forEach(q => line(() => run(q), w)); else if (e.kind === "body") { line(() => { x.moveTo(e.at[0].x * s, e.at[0].y * s); x.lineTo(e.at[1].x * s, e.at[1].y * s); x.lineTo(e.at[2].x * s, e.at[2].y * s); }, w, PENCIL, [5, 5]); e.at.forEach(q => line(() => { x.moveTo(q.x * s + 6, q.y * s); x.arc(q.x * s, q.y * s, 6, 0, 7); }, w)); } }
    const d = S.draft; if (d) { if (d.box) line(() => box(d.box), 2, PENCIL, [6, 5]); if (d.seg) line(() => seg(d.seg), 2); if (d.first) line(() => seg(d.first), 2); if (d.pts) d.pts.forEach(q => line(() => { x.moveTo(q.x * s + 6, q.y * s); x.arc(q.x * s, q.y * s, 6, 0, 7); }, 2)); }
    if (S.tool !== "crop") { // the start, the end of the fade, the last row
      const quiet = S.by === "none"; x.globalAlpha = quiet ? 0.55 : 1; line(() => { x.moveTo(0, p.y0 * s); x.lineTo(W, p.y0 * s); }, 2); if (p.ramp > 0 && course(p) !== "grow") line(() => { x.moveTo(0, (p.y0 + p.ramp) * s); x.lineTo(W, (p.y0 + p.ramp) * s); }, 1.6, PENCIL, [3, 6]); if (p.y1 < S.H) line(() => { x.moveTo(0, p.y1 * s); x.lineTo(W, p.y1 * s); }, 1.6, PENCIL, [10, 6]);
      if (W > 150) { tag((quiet ? "从哪开始拉长？拖这里" : "从这里开始拉长"), W - 6, p.y0 * s - 15, true); if (p.ramp > 0) tag(S.by === "auto" && S.all.verdict && S.all.verdict.least ? "再往下都按 ×" + fx(p.k) + " 算" : { fade: "到这里拉满", grow: "越往下拉得越长", hump: "这里拉得最长" }[course(p)], W - 6, (p.y0 + p.ramp) * s + (course(p) === "grow" ? -15 : 15), true); if (p.y1 < S.H) tag("拉到这里为止", W - 6, p.y1 * s - 15, true); } x.globalAlpha = 1;
    }
    if (S.eye) { // magnifier beside the pointer
      const r = Math.min(64, W * 0.3), z = Math.max(2.2, 2.6 / s), X = S.eye.x * s, Y = S.eye.y * s, cx = clamp(X + (X < W / 2 ? r + 34 : -r - 34), r + 2, W - r - 2), cy = clamp(Y - r - 30, r + 2, H - r - 2), n = r / (s * z), o = S.crop || { x: 0, y: 0 };
      x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = "#231a1f"; x.fill(); x.clip(); x.imageSmoothingEnabled = s * z < 3; try { x.drawImage(S.full, o.x + S.eye.x - n, o.y + S.eye.y - n, 2 * n, 2 * n, cx - r, cy - r, 2 * r, 2 * r); } catch (err) { /* outside the picture */ } x.strokeStyle = PENCIL; x.lineWidth = 1.4; x.beginPath(); x.moveTo(cx - r, cy); x.lineTo(cx + r, cy); x.moveTo(cx, cy - r); x.lineTo(cx, cy + r); x.stroke(); x.restore(); x.strokeStyle = "#fff"; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke();
    }
  }

  /* ------------------------------------------------------------ in words */
  /* how the factor runs down the picture: at once, fading in, growing to the very bottom, or up and down again */
  const course = p => !(p.ramp > 0) ? "cut" : p.curve && p.curve[p.curve.length - 1][1] < 1 + 0.75 * (p.k - 1) ? "hump" : p.y0 + p.ramp > 0.97 * S.H ? "grow" : "fade";
  const where = p => "从" + row(p.y0) + { cut: "开始。", fade: "开始，到" + row(p.y0 + p.ramp) + "拉满。", grow: "开始，越往下拉得越长。", hump: "开始，" + row(p.y0 + p.ramp) + "附近拉得最长，再往下又慢慢恢复。" }[course(p)];
  const pct = k => Math.round(Math.abs(k - 1) * 100), row = y => "第 " + Math.round(y) + " 行", WHO = { trace: "像素暗纹", shake: "镜头晃动", repeat: "重复花纹", lines: "直线" };
  function verdict() {
    const v = S.all.verdict, p = S.p, m = S.mine.find(e => e.id === S.by), busy = !!S.steps; let h, t; const acts = [];
    const grown = p.k > 1.004 ? (course(p) === "hump" ? "中间一段被拉长，最多约 " + pct(p.k) + "%" : p.ramp > 0 ? "下半截逐渐拉长，最多约 " + pct(p.k) + "%" : "下半截被拉长了约 " + pct(p.k) + "%") : p.k < 0.996 ? "下半截被压短了约 " + pct(p.k) + "%" : "", side = Math.abs(p.kx - 1) < 0.012 ? "" : p.kx < 1 ? "整张还被横向压窄了约 " + pct(p.kx) + "%。" : "整张还被横向拉宽了约 " + pct(p.kx) + "%。";
    if (S.kind === "none") return { h: "先打开一张图", t: "可以直接把文件拖进来，也可以粘贴。文件只在你的浏览器里处理，不上传。", acts, busy: false };
    if (S.by === "hand") { h = grown || "现在没有拉伸"; t = (grown ? "这是你手动调的数，不是量出来的。" : "倍数是 1.00，左右两张一样。") + side; if (v && v.state === "stretched") acts.push(["回到自动量的数", () => use(v.p, "auto")]); }
    else if (m) { h = m.across ? (p.kx < 1 ? "整张被横向压窄了约 " : "整张被横向拉宽了约 ") + pct(p.kx) + "%" : grown || "没有拉长"; t = (m.across ? "" : where(p)) + "按你自己量的" + m.name + "算的" + (m.err ? "，误差约 ±" + fx(Math.max(0.01, m.err)) : "") + "。" + (m.across ? "" : side); }
    else if (!v && busy) { h = "正在量"; t = S.seen ? "正在一帧一帧地看，看了 " + S.seen + " 帧。" : "先看像素里有没有放大过的痕迹，再找花纹和直线。"; }
    else if (v && v.state === "stretched") {
      const both = v.from.length > 1; h = v.rival ? "下半截被拉长过，倍数拿不准" : v.least && p.k > 1 ? "下半截至少被拉长了约 " + pct(p.k) + "%" : grown || "下半截被拉长过"; t = (v.least && p.ramp > 0 ? "从" + row(p.y0) + "开始，越往下越长。" : where(p)) + side;
      if (v.rival) { t += "读出来是 ×" + fx(v.p.k) + "，也可能是 ×" + fx(v.rival) + "。看看哪个还原后更自然，或者自己量一处核对。"; acts.push(["用 ×" + fx(v.p.k), () => use(v.p, "auto")], ["用 ×" + fx(v.rival), () => use(v.rivalP || AF.withK(v.p, v.rival), "auto")]); }
      else t += both ? v.from.map(n => WHO[n]).join("、") + ["", "", "两", "三", "四"][v.from.length] + "把尺子对得上，把握比较大。" : v.level > 2 ? WHO[v.from[0]] + "读得很清楚。" : "这是" + WHO[v.from[0]] + "一把尺子的读数，最好再拿别的核对一下。"; if (v.vague) t += "拉了多少比较清楚，从哪开始、怎么过渡拿不太准。"; if (v.loose) t += "起点那一带比较光滑，真正开始的位置可能还要靠上。"; if (v.least) t += "等距的东西只到" + row(S.all.repeat.low) + "，再往下看不到，那里可能拉得更多。"; else if (v.slant) t += "镜头是仰着或俯着拍的，倍数可能差一成左右。";
    } else if (busy) { h = "正在量"; t = (S.all.trace && !S.all.trace.found ? "像素里没找到痕迹，" : "") + (S.steps.includes("shake") ? "再看画面怎么跟着镜头晃。" : "再看花纹和直线。"); }
    else if (v && v.state === "clean") { const s = v.clearBy.includes("shake"), rows = "从" + row(v.clearFrom) + "到" + row(v.clearTo); h = s ? "背景没有拉长过" : "中间没有拉长过"; t = (s ? "背景" + rows + "都是整片一起晃的。" : v.clearBy.map(n => WHO[n]).join("和") + rows + "一直没变。") + "这一段里要是有哪一行开始拉长，超过 ×" + fx(v.upTo) + " 就藏不住。整张一起拉高" + (s ? "，或者滤镜只改人、不动背景，这里" : "的话") + "看不出来。"; }
    else if (v && v.why === "conflict") { h = "两把尺子对不上"; t = WHO[v.from[0]] + "读出 ×" + fx(v.p.k) + "，" + WHO[v.other.from] + "读出 ×" + fx(v.other.k) + "。可能是画面拼接过、拉过不止一次，或者有一把看错了。"; acts.push(["先按 ×" + fx(v.p.k), () => use(v.p, "auto")], ["先按 ×" + fx(v.other.k), () => use(v.other, "auto")]); }
    else if (v && v.why === "blind") { h = "画面被拉长过，看不出从哪开始"; t = row(v.p.y0) + "往下有放大 ×" + fx(v.p.k) + (v.rival ? "（也可能是 ×" + fx(v.rival) + "）" : "") + " 的痕迹。再往上太光滑，就算拉过也留不下痕迹。可能只拉了下半截，也可能整张都拉高了。"; acts.push(["按只拉了下半截还原", () => use(v.p, "auto")], ["按整张拉高还原", () => use({ y0: 1, y1: S.H, k: v.p.k, ramp: 0, kx: 1 }, "auto")]); }
    else if (v && v.whole) { h = "整张图被拉高过"; t = "从上到下都有放大的痕迹，不是只拉下半截。读数大约 ×" + fx(v.whole) + "，不太稳，最好框一个圆的或方的东西核对。改过画面比例，或者相机、软件自己处理过，也会这样。"; acts.push(["按整张拉高还原", () => use({ y0: 1, y1: S.H, k: v.whole, ramp: 0, kx: 1 }, "auto")]); }
    else if (v && v.p && v.why === "weak" && v.from[0] === "shake") { h = "有点像拉过，但证据不够"; t = "画面跟着镜头晃的时候，" + row(v.p.y0) + "往下晃得更厉害，像是拉长了 ×" + fx(v.p.k) + "。可是画面里有远有近，镜头又在走动，近处本来也会这样。自己量一处再下结论。"; acts.push(["按 ×" + fx(v.p.k) + " 看看", () => use(v.p, "auto")]); }
    else if (v && v.p) { h = "有点像拉过，但证据不够"; t = "只有一点痕迹，读出来是 ×" + fx(v.p.k) + (v.rival ? " 或 ×" + fx(v.rival) : "") + (v.why === "objection" ? { lines: "，可是按这个还原会把画面里的直线弄弯", repeat: "，可是按这个还原，等距的东西反而不等距了", shake: "，可是按这个还原，画面跟着镜头晃的样子反而不对了" }[v.against[0]] : "") + "。自己量一处再下结论。"; acts.push(["按 ×" + fx(v.p.k) + " 看看", () => use(v.p, "auto")]); }
    else { h = "看不出来"; t = "这不等于没拉过。" + advice(); }
    return { h, t, acts, busy: busy && !(v && v.state === "stretched") };
  }
  const WIDTHS = [540, 640, 720, 750, 828, 1080, 1125, 1170, 1179, 1242, 1284, 1290, 1280, 1440];
  function advice() {
    const i = S.info, K = S.all.shake, clue = S.kind === "video" ? "从平台下载的视频多半压得太狠，像素里的痕迹留不下来。" + (K && K.why === "still" ? "镜头又没动，靠晃动也量不了。" : "靠晃动量的话，要手持拍的、背景大多不动的一段，可以换个位置再量一次。") : i && i.quality && i.quality < 72 ? "这个文件压得太狠（保存质量约 " + i.quality + "），像素里的痕迹留不下来，能找到更早的文件最好。" : WIDTHS.includes(S.W) ? "图宽正好 " + S.W + "，多半被平台缩小过，像素里的痕迹缩一次就没了，能找到原图最好。" : "";
    return clue + "画面里要是有本来是直的、方的、圆的或者等距的东西，用图下面的按钮自己量一处。";
  }
  /* one block per ruler: { id, name, read, tone, text, svg, use, show, more } */
  function rulers() {
    const A = S.all, T = A.trace, R = A.repeat, L = A.lines, v = A.verdict || {}, wait = n => S.steps && S.steps.includes(n), out = [], cur = S.by === "auto" ? v.from || [] : [];
    const put = o => out.push(Object.assign({ read: "没量到", tone: "none" }, o));
    if (S.kind === "none") return out;
    const many = S.kind === "video" && T && T.frames ? "单看一帧看不清，所以把 " + T.frames + " 帧加起来看。" : "";
    if (!T) put({ id: "trace", name: "像素暗纹", read: wait("trace") ? "正在量" : "–", text: S.kind === "video" ? "放大过的像素里会留下均匀的节拍。一帧里很淡，几十帧加起来就看得见。" : "放大过的像素里会留下均匀的节拍。" });
    else if (T.found) {
      const ok = T.clear, two = !T.sure && T.ranked && T.ranked[1] && Math.abs(T.ranked[1].s / T.k - 1) > 0.015, weak = ok ? "" : T.crushed ? "不过这个文件压得太狠，压缩自己也会造出类似的节拍，所以不作数。" : "不过它很弱，单凭这个不作数。";
      put({ id: "trace", name: "像素暗纹", read: "×" + fx(T.k) + (two ? " 或 ×" + fx(T.ranked[1].s) : ""), tone: ok ? "" : "none", on: cur.includes("trace"), svg: T.ramp > 0 ? graph(T) : beat(T), p: { y0: T.y0, y1: T.y1, k: T.k, ramp: T.ramp, curve: T.curve },
        text: many + (T.ramp > 0 ? "把一行像素放大，新的行就得由旧的两行调出来，调的比例会按节拍重复，节拍的快慢就是倍数。" + (course(T) === "fade" ? "从" + row(T.y0) + "到" + row(T.y0 + T.ramp) + "，这个节拍一路在变，再往下就稳住了" : row(T.y0) + "往下，这个节拍一路在变") + "。跟着它一行一行往下读，就知道每一行拉长了多少" + (two ? "。不过有两种读法都说得通。" : "。") + weak : "把一行像素放大，新的行就得由旧的两行调出来，调的比例会按固定节拍重复。" + row(T.y0) + (T.blind ? "往下有这种节拍，再往上太光滑，有没有都看不出来。" : "往下有这种节拍，往上没有。") + "节拍的快慢就是倍数" + (two ? "，这里有两种解释都说得通。" : "。") + weak) });
    } else if (T.whole && T.whole.sure) put({ id: "trace", name: "像素暗纹", read: "整张约 ×" + fx(T.whole.k), tone: "", text: many + "从第一行到最后一行都有同样的节拍，说明整个画面在竖直方向放大过，不是只拉下半截。" });
    else put({ id: "trace", name: "像素暗纹", text: many + (T.few ? "没能连着看到几帧，这把尺子用不上。换个位置再量一次试试。" : T.tooSmall ? "画面太小了，数不出节拍。" : S.kind === "video" ? "没找到只在下半截出现的放大节拍。没拉过会这样，拉完又被平台缩小过、压得很狠也会这样。滤镜要是一直跟着人动，也容易看漏。" : "没找到只在下半截出现的放大节拍。没拉过会这样，拉完又缩小过、压得很狠、加过颗粒也会这样。") + (T.uniform && T.uniform.length ? "倒是看得出整个画面等比例缩放过，这很常见，不算拉腿。" : "") });
    if (S.kind === "video") {
      const K = A.shake, lim = K && [1.08, 1.15, 1.3].find(k => clear(K.limit, k)), c = lim && clear(K.limit, lim), seen = K && K.tracks ? "跟着 " + K.tracks.toLocaleString("en") + " 个点看了 " + K.pairs + " 对画面，" : "";
      if (!K) put({ id: "shake", name: "镜头晃动", read: wait("shake") ? "正在量" : "–", text: "手拿着拍，画面总在轻轻晃。被拉长的那一截，上下晃得也会更厉害。" });
      else if (K.found) put({ id: "shake", name: "镜头晃动", read: "×" + fx(K.k), on: cur.includes("shake"), svg: sway(K, K), p: { y0: K.y0, y1: K.y1, k: K.k, ramp: K.ramp },
        text: "手拿着拍，整个画面会一起轻轻晃。拉长过的那一截，上下晃的幅度也跟着变大，左右不变，光靠镜头动是晃不出这个样子的。" + seen + (K.ramp > 0 ? "从" + row(K.y0) + "起，越往下晃得越厉害，最多是本来的 " + fx(K.k) + " 倍。" : row(K.y0) + "往下，上下晃的幅度是本来的 " + fx(K.k) + " 倍。") + "视频压得再狠，这个也还在。" + (K.sure ? "" : "不过画面里有远有近，把握小一些。") });
      else if (c) put({ id: "shake", name: "镜头晃动", read: lim < 1.2 ? "没变过" : "没大变化", tone: lim < 1.2 ? "good" : "none", svg: sway(K, null), text: seen + "从" + row(c[0]) + "到" + row(c[1]) + "，画面跟着镜头晃的幅度都对得上，这一段里没有哪一行开始拉长（超过 ×" + fx(lim) + " 会看出来）。" + (lim < 1.2 ? "" : "晃得比较轻，拉得少就看不出来。") });
      else if (K.hint) put({ id: "shake", name: "镜头晃动", read: "像是 ×" + fx(K.k), svg: sway(K, K), text: seen + row(K.y0) + "往下，上下晃得更厉害，大约是本来的 " + fx(K.k) + " 倍。可是画面里有远有近，镜头又在走动，近处本来就会这样，分不清是不是拉过，所以不作数。" });
      else put({ id: "shake", name: "镜头晃动", text: { none: "能跟住的点太少，画面太糊、太空，或者晃得太快。", still: "镜头几乎没动，像是架着拍的。没有晃动，这把尺子就用不上。", busy: "画面里在动的东西太多，分不清是镜头在晃还是东西在动。", depth: "下半截是晃得更厉害，可是画面里有远有近，镜头又在走动，近处本来就会这样，分不清是不是拉过。" }[K.why] || seen + "没看出哪一截上下晃得特别厉害。拉得很少，或者晃得太轻，也会这样。" });
    }
    if (!R) put({ id: "repeat", name: "重复花纹", read: wait("repeat") ? "正在量" : "–", text: "砖缝、瓷砖、百叶、台阶，本来应该一样宽。" });
    else if (R.found) put({ id: "repeat", name: "重复花纹", read: "×" + fx(R.k), tone: R.sure ? "" : "none", on: cur.includes("repeat"), svg: spacing(R), show: true, p: { y0: R.y0, y1: S.H, k: R.k, ramp: R.ramp },
      text: "画面里有等距的东西。" + (R.ramp > 0 ? "从" + row(R.y0) + "起，间距越往下越大。" : row(R.y0) + "往下，间距突然变大。") + "看了 " + (R.wins + R.loses + Math.max(0, 0)) + " 条竖带，" + R.wins + " 条都这么说。镜头仰俯也会让间距变化，这部分已经扣掉。" + (R.sure ? "" : "不过换一种镜头角度也勉强说得通，把握不大。") });
    else { const c = clear(R.limit); put(c ? { id: "repeat", name: "重复花纹", read: "没变过", tone: "good", text: "等距的东西从" + row(c[0]) + "到" + row(c[1]) + "间距一直没变，这一段里没有哪一行开始拉长（超过 ×1.08 会看出来）。" } : { id: "repeat", name: "重复花纹", text: "没找到从上到下等距的东西，比如砖缝、瓷砖、百叶、台阶。" }); }
    if (!L) put({ id: "lines", name: "直线", read: wait("lines") ? "正在量" : "–", text: "斜的直线被拉过，会在同一行打折。" });
    else {
      const w = S.against && v.p ? S.against.reduce((a, q) => { if (q > 1.5) a[0]++; else if (q < -1.5) a[1]++; return a; }, [0, 0]) : null, c = clear(L.limit), said = v.p && w && w[0] + w[1] > 0;
      if (said && (v.from.includes("lines") || (v.against || []).includes("lines"))) { const yes = v.from.includes("lines"); put({ id: "lines", name: "直线", read: yes ? "同意" : "反对", tone: yes ? "good" : "none", on: yes, show: true, text: yes ? "按上面的倍数还原，画面里有 " + w[0] + " 段折了的斜线变直了" + (w[1] ? "，只有 " + w[1] + " 段变弯。" : "。") : "按上面的倍数还原，有 " + w[1] + " 段本来直的线反而弯了。" }); }
      else if (c) put({ id: "lines", name: "直线", read: "没打折", tone: "good", text: "有几条斜的直线穿过" + row(c[0]) + "到" + row(c[1]) + "，中间没有折，所以这一段里没有哪一行开始拉长。" });
      else put({ id: "lines", name: "直线", read: "没量到", text: L.lines ? "画面里的斜线不够长，或者没有穿过关键的位置。你要是知道哪条本来是直的，点图下面的“点一条直的东西”，一条就够。" : "没有够长的斜线。横的和竖的线怎么拉都还是直的，帮不上忙。" });
    }
    const i = S.info; if (i && i.type) put({ id: "file", name: "文件记录", read: [i.type, i.quality ? "质量约 " + i.quality : ""].filter(Boolean).join("，"), text: (i.software ? "文件里留着软件的名字：<b>" + esc(i.software) + "</b>。" + (i.retouch ? "它有修图功能，但写着它只说明经它存过，不等于拉过腿。" : "") : "文件里没有留下修图软件的名字。平台转存时常会把这些抹掉。") + (i.make || i.model ? "拍摄设备写的是 " + esc((i.make + " " + i.model).trim()) + "。" : "") });
    for (const e of S.mine) out.push({ id: e.id, name: e.title, read: e.k != null ? (e.across ? "横向 ×" : "×") + fx(e.k) + (e.lo ? "" : "") : e.good || "没量到", tone: e.k != null ? "" : e.good ? "good" : "none", on: S.by === e.id, text: e.text, mine: e, show: true });
    return out;
  }
  /* longest run of rows where nothing can start, if it says anything about the middle of the picture */
  function clear(l, top) { if (!l || !l.length) return null; let best = null, a = null, z = null; for (const q of l.concat([{ k: 9, y: 9e9 }])) { if (q.k <= (top || 1.08)) { if (a == null) a = q.y; z = q.y; } else { if (a != null && (!best || z - a > best[1] - best[0])) best = [a, z]; a = null; } } return best && Math.min(best[1], 0.75 * S.H) - Math.max(best[0], 0.25 * S.H) > 0.12 * S.H ? best : null; }
  /* small pictures made of the measured numbers themselves; drawn narrower on a phone, so that their words stay readable */
  const wide = () => $("rulers").clientWidth < 480 ? 350 : 640;
  function graph(T) {
    const W = wide(), H = 112, X = y => 46 + y / S.H * (W - 54), Y = s => H - 26 - (s - 1) / Math.max(0.08, T.k - 1) * (H - 44), d = []; for (let y = 0; y <= S.H; y += S.H / 160) d.push((d.length ? "L" : "M") + X(y).toFixed(1) + " " + Y(AF.scaleAt(Math.min(y, S.H - 1), T)).toFixed(1));
    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="从画面顶到底，每一行拉长到原来的几倍"><path d="M46 ' + Y(1).toFixed(1) + "H" + (W - 8) + '" stroke="var(--line)" stroke-width="1.5"/><path d="' + d.join("") + '" fill="none" stroke="var(--pencil)" stroke-width="2.4" stroke-linejoin="round"/><text x="0" y="' + (Y(1) + 4).toFixed(0) + '">×1</text><text x="0" y="' + (Y(T.k) + 4).toFixed(0) + '">×' + fx(T.k) + '</text><text x="46" y="' + (H - 4) + '">画面顶</text><text x="' + (W - 8) + '" y="' + (H - 4) + '" text-anchor="end">画面底</text></svg>';
  }
  function beat(T) {
    if (!T.below) return ""; const W = wide(), H = 58, top = Math.max(60, ...T.below) * 1.05, path = (a, y) => a.map((v, i) => (i ? "L" : "M") + (96 + i * (W - 104) / 160).toFixed(1) + " " + (y - Math.min(1, Math.sqrt(v / top)) * (H - 14)).toFixed(1)).join(""), X = 96 + T.line * 320 * (W - 104) / 160, strip = (a, y, t, c) => '<path d="' + path(a, y) + '" fill="none" stroke="' + c + '" stroke-width="2"/><text x="0" y="' + (y - 4) + '">' + t + "</text>";
    return '<svg viewBox="0 0 ' + W + " " + (T.above ? 146 : 84) + '" role="img" aria-label="节拍强弱图：起点以下有一根尖峰，起点以上没有">' + (T.above ? strip(T.above, 58, "起点以上", "var(--soft)") : "") + strip(T.below, T.above ? 122 : 62, "起点以下", "var(--pencil)") + (T.sure ? '<text x="' + clamp(X, 170, W - 80).toFixed(0) + '" y="' + (T.above ? 142 : 82) + '" text-anchor="middle">尖峰的位置就是倍数</text>' : "") + "</svg>";
  }
  /* how far the points of every band of rows really moved up and down, against what the camera's movement asks for */
  function sway(K, p) {
    const q = (K.shape || []).filter(v => v[1] > 0.4 && v[1] < 2.4); if (q.length < 6) return ""; const W = wide(), H = 120, hi = Math.max(1.3, ...q.map(v => v[1])) * 1.03, lo = Math.min(0.85, ...q.map(v => v[1])), X = y => 46 + y / S.H * (W - 54), Y = s => H - 26 - (s - lo) / (hi - lo) * (H - 40), d = []; for (let y = 0; y <= S.H; y += S.H / 160) d.push((d.length ? "L" : "M") + X(y).toFixed(1) + " " + Y(p ? AF.scaleAt(Math.min(y, S.H - 1), p) : 1).toFixed(1));
    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="从画面顶到底，上下晃动的幅度是本来的几倍"><path d="M46 ' + Y(1).toFixed(1) + "H" + (W - 8) + '" stroke="var(--line)" stroke-width="1.5"/><path d="' + d.join("") + '" fill="none" stroke="var(--pencil)" stroke-width="1.6"/>' + q.map(v => '<circle cx="' + X(v[0]).toFixed(1) + '" cy="' + Y(v[1]).toFixed(1) + '" r="3" fill="var(--pencil)"/>').join("") + '<text x="0" y="' + (Y(1) + 4).toFixed(0) + '">×1</text>' + (p ? '<text x="0" y="' + (Y(p.k) + 4).toFixed(0) + '">×' + fx(p.k) + "</text>" : "") + '<text x="46" y="' + (H - 4) + '">画面顶</text><text x="' + (W - 8) + '" y="' + (H - 4) + '" text-anchor="end">画面底</text></svg>';
  }
  function spacing(R) {
    if (!R.show || !R.show.length) return ""; const W = wide(), H = 120, pts = []; for (const c of R.show) for (let i = 1; i < c.ys.length; i++) pts.push([(c.ys[i] + c.ys[i - 1]) / 2, c.ys[i] - c.ys[i - 1], c]); const base = new Map(); for (const c of R.show) { const a = pts.filter(q => q[2] === c && q[0] < R.y0).map(q => q[1]).sort((p, q) => p - q); if (a.length > 1) base.set(c, a[a.length >> 1]); }
    const rel = pts.filter(q => base.has(q[2])).map(q => [q[0], q[1] / base.get(q[2])]); if (rel.length < 6) return ""; const hi = Math.max(1.3, ...rel.map(q => q[1])) * 1.04, lo = 0.85, X = y => 40 + y / S.H * (W - 48), Y = s => H - 26 - (s - lo) / (hi - lo) * (H - 40);
    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="从画面顶到底，间距变成原来的几倍"><path d="M40 ' + Y(1).toFixed(1) + "H" + (W - 8) + '" stroke="var(--line)" stroke-width="1.5"/>' + rel.map(q => '<circle cx="' + X(q[0]).toFixed(1) + '" cy="' + Y(q[1]).toFixed(1) + '" r="2.6" fill="var(--pencil)"/>').join("") + '<text x="0" y="' + (Y(1) + 4).toFixed(0) + '">×1</text><text x="0" y="' + (Y(R.k) + 4).toFixed(0) + '">×' + fx(R.k, 1) + '</text><text x="40" y="' + (H - 4) + '">画面顶</text><text x="' + (W - 8) + '" y="' + (H - 4) + '" text-anchor="end">画面底</text></svg>';
  }

  function refresh() {
    const o = verdict(); $("head").textContent = o.h; $("sub").textContent = o.t; document.querySelector(".words").classList.toggle("busy", o.busy); $("acts").replaceChildren(...o.acts.map(([t, f]) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = t; b.onclick = f; return b; }));
    $("rulers").replaceChildren(...rulers().map(r => {
      const d = document.createElement("div"); d.className = "ruler" + (r.on ? " on" : ""); d.innerHTML = "<h3>" + esc(r.name) + '</h3><div class="read ' + (r.tone || "") + '">' + esc(r.read) + "</div><p>" + r.text + "</p>" + (r.svg || ""); const u = document.createElement("div"); u.className = "use"; const add = (t, f, on) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = t; if (on != null) b.setAttribute("aria-pressed", on); b.onclick = f; u.append(b); };
      if (r.mine && r.mine.kind === "box") { const l = document.createElement("label"), n = document.createElement("input"); l.textContent = "它真实的高除以宽 "; n.type = "number"; n.min = 0.1; n.max = 10; n.step = 0.01; n.value = fx(r.mine.ratio); n.style.width = "5.5em"; n.onchange = () => { const v = parseFloat(n.value); if (v > 0) { r.mine.ratio = v; adopt(r.mine); } }; l.append(n); u.append(l); }
      if (r.mine && r.mine.k != null && !r.on) add("用这个数", () => adopt(r.mine)); else if (r.p && !r.on && !S.steps) add("用这个数", () => use(r.p, "auto")); for (const [t, f] of r.tries || []) add(t, f);
      if (r.show) add(S.mark === r.id ? "不用标了" : "在图上标出来", () => { S.mark = S.mark === r.id ? null : r.id; if (S.view === "after") look("both"); refresh(); if (S.mark && $("stage").getBoundingClientRect().bottom < 200) $("stage").scrollIntoView({ block: "start", behavior: still.matches ? "auto" : "smooth" }); });
      if (r.mine) add("删掉", () => { S.mine = S.mine.filter(e => e !== r.mine); if (S.by === r.mine.id) { const v = S.all.verdict; if (v && v.state === "stretched") use(v.p, "auto"); else use(blank(), "none"); } else refresh(); }); if (u.children.length) d.append(u); return d;
    }));
    const p = S.p, put = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; }; put("kNum", fx(p.k)); put("y0Num", Math.round(p.y0)); put("rampNum", Math.round(p.ramp)); put("y1Num", Math.round(p.y1)); put("kxNum", fx(p.kx)); const v = S.all.verdict; $("resetBtn").hidden = S.by === "auto" || S.by === "none"; $("resetBtn").textContent = v && v.state === "stretched" ? "回到自动量的数" : "回到没拉过的样子";
    $("cap").textContent = S.demo ? "示例是程序画的，下半截拉长了 1.45 倍。" : S.kind === "none" ? "" : S.view === "after" ? "还原后是估计值，不是原片。" : S.W + "×" + S.H + "，刻度每一格代表同样的真实长度。"; for (const id of ["saveBtn", "saveCmp"]) $(id).disabled = !S.W; $("saveVid").hidden = S.kind !== "video"; $("uncrop").hidden = !S.crop; paint();
  }
  const hint = (t, warn) => { $("hint").textContent = t || ""; $("hint").className = "hint" + (warn ? " warn" : ""); };

  /* ------------------------------------------------------------ measuring by hand */
  const LINE1 = "蓝线是找到的斜线。点一条本来应该是直的，比如扶手、墙脚、地砖缝。最好从上半截一直伸到下半截。";
  const SAY = { line: LINE1, rect: "拖一个框，套住本来是正方形的东西，比如插座、瓷砖。要正对镜头的才准。", ellipse: "拖一个框，贴住一个圆的东西。盘子和钟要正对镜头，球要靠近画面中间才准。", gap: "第一段：在横线上面，竖着拖过几格等距的东西，比如 5 条砖缝。", body: "依次点三下：头顶，膝盖中间，脚底。", crop: "拖一个框，只留被拉长的那块画面，比如画中画。" };
  function pick(t) { S.tool = S.tool === t ? null : t; S.draft = null; S.picked = []; S.near = -1; S.eye = null; for (const b of $("tools").querySelectorAll("[data-tool]")) b.setAttribute("aria-pressed", b.dataset.tool === S.tool); if (S.tool && S.view === "after") look("both"); hint(S.tool ? (S.tool === "line" && !S.pieces ? "正在找画面里的线，稍等一下。" : SAY[S.tool]) : ""); if (S.W) over(); }
  function solveGap(e) { const len = (g, k) => { const q = Object.assign({}, S.p, { k }); return AF.unmapY(g.b, q) - AF.unmapY(g.a, q); }, f = k => len(e.B, k) - len(e.A, k); let lo = 0.4, hi = 4, a = f(lo); if (a * f(hi) > 0) return null; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2, v = f(m); if (v * a > 0) { lo = m; a = v; } else hi = m; } return (lo + hi) / 2; }
  /* what one hand measurement says under the current start and fade */
  function work(e) {
    const p = S.p; e.k = null; e.across = false; e.good = "";
    if (e.kind === "box") { const b = e.box, r = AF.kFromBox(b, p, e.ratio), n = b.shape === "ellipse" ? "圆" : "方框"; e.name = n; e.title = "你框的" + n; e.text = "框里高 " + fx(b.h, 0) + "、宽 " + fx(b.w, 0) + " 像素。"; const off = f => { const h = f(Object.assign({}, b, { y: b.y - b.eh / 2, h: b.h + b.eh })), w = f(Object.assign({}, b, { x: b.x - b.ew / 2, w: b.w + b.ew })), k = f(b); return h && w && k ? Math.hypot(h - k, w - k) : 0; }; if (r.frac < 0.15) { e.across = true; e.k = AF.kxFromBox(b, p, e.ratio).kx; e.err = off(q => AF.kxFromBox(q, p, e.ratio).kx); e.text += "它在横线上面，高度没被动过，所以量的是横向。"; } else { e.k = r.k; e.err = off(q => AF.kFromBox(q, p, e.ratio).k); e.text += r.k == null ? "按现在的起点算不出合理的倍数，看看横线的位置对不对。" : r.frac < 0.98 ? "只有 " + Math.round(r.frac * 100) + "% 落在横线下面，已经按比例算进去。" : "整个落在横线下面，高比宽多出来的就是拉伸。"; } if (e.k != null) { e.text += "框的边可能差一点，折合倍数约 ±" + fx(Math.max(0.01, e.err)) + "。"; const far = b.shape === "ellipse" ? Math.abs(b.y + b.h / 2 - S.H / 2) / (Math.max(S.W, S.H) / 2) : 0, grow = Math.hypot(1, 0.7 * far) - 1; if (grow > 0.03) e.text += "要是它是个球，离画面中间这么远，镜头自己就能让它显得高出最多约 " + Math.round(grow * 100) + "%，这里没有扣掉。"; } }
    else if (e.kind === "gap") { e.k = solveGap(e); e.name = "两段间距"; e.title = "你比的两段间距"; e.text = "上面一段 " + fx(e.A.b - e.A.a, 0) + " 像素，下面一段 " + fx(e.B.b - e.B.a, 0) + " 像素。" + (e.k == null ? "两段要一段在横线上面，一段在下面。" : "本来应该一样长。"); }
    else if (e.kind === "body") { const y = e.at.map(q => q.y), b = AF.bodyEstimate(y[0], y[1], y[2], p, "knee"); e.k = b.k50; e.name = "人体比例"; e.title = "人体比例，只当参考"; e.text = e.k == null ? "算不出来，看看三个点是不是头顶、膝盖、脚底。" : "按普通人的平均比例，大约是 ×" + fx(b.kB) + " 到 ×" + fx(b.kA) + "。有人天生腿长，仰拍和厚底鞋也会让这个数偏大，所以不能当证据。"; }
    else if (e.kind === "line") { const f = e.fit; e.name = "直线"; e.title = "你点的直线"; if (f.k) { e.k = f.k; e.text = "它在" + row(f.y0) + (f.ramp > 0 ? "到" + row(f.y0 + f.ramp) + "之间慢慢弯过去" : "打了一个折") + "，离直线最多差 " + fx(f.before * 2, 1) + " 像素。按 ×" + fx(f.k) + " 还原就变直了。"; } else if (f.straight) { e.good = "是直的"; e.text = "从" + row(f.from) + "到" + row(f.to) + "都是直的，这一段里没有哪一行开始拉长" + (f.limit < 1.9 ? "，超过 ×" + fx(f.limit) + " 会看出来。" : "。不过它太短或者太陡，只能排除很大的拉伸。"); } else e.text = f.short ? "太短了，看不出有没有打折。换一条长一点的，或者把被挡断的另一截也点上。" : "它是弯的，但怎么还原都直不了，可能本来就不是直的。"; }
    return e;
  }
  function add(e) { e.id = "m" + (++S.seq); if (e.kind === "line") S.mine = S.mine.filter(q => !(q.kind === "line" && q.live)); S.mine.push(work(e)); return e; }
  function adopt(e) { work(e); if (e.k == null) return refresh(); if (e.across) { S.p.kx = clamp(e.k, 0.5, 1.6); S.by = e.id; for (let i = 0; i < 2; i++) S.mine.forEach(work); refresh(); return; } const f = e.kind === "line" ? e.fit : null; use(Object.assign({}, S.p, { k: e.k }, f && f.k ? { y0: f.y0, ramp: f.ramp, y1: S.H } : {}), e.id); }
  function lineDone(m) {
    if (!m.fit) return; const old = S.mine.find(e => e.kind === "line" && e.live), e = add({ kind: "line", live: true, fit: m.fit, runs: m.ids.map(i => S.pieces[i]) }); if (e.k) { adopt(e); hint("按这条线算是 ×" + fx(e.k) + "，已经用上。同一条线要是被挡断了，把另一截也点上会更准。"); } else { if (old && S.by === old.id) S.by = "hand"; refresh(); hint(e.text, !e.good); }
  }
/* Pull a frame drawn by hand onto the edges beside it, looking at the picture's own colours. */
  function framed(t, b) {
    const m = Math.max(10, 0.2 * Math.max(b.w, b.h)), X = Math.floor(clamp(b.x - m, 0, S.W)), Y = Math.floor(clamp(b.y - m, 0, S.H)), w = Math.ceil(Math.min(S.W, b.x + b.w + m)) - X, h = Math.ceil(Math.min(S.H, b.y + b.h + m)) - Y, s = Math.min(1, 720 / Math.max(w, h)), c = document.createElement("canvas"), o = S.crop || { x: 0, y: 0 }; c.width = Math.max(8, Math.round(w * s)); c.height = Math.max(8, Math.round(h * s));
    const x = c.getContext("2d", { willReadFrequently: true }), u = c.width / w, v = c.height / h; x.imageSmoothingQuality = "high"; x.drawImage(S.full, o.x + X, o.y + Y, w, h, 0, 0, c.width, c.height);
    const q = AF.shape[t]({ d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }, { x: (b.x - X) * u, y: (b.y - Y) * v, w: b.w * u, h: b.h * v }), e = add({ kind: "box", ratio: 1, box: Object.assign({ shape: t }, q ? { x: X + q.x / u, y: Y + q.y / v, w: q.w / u, h: q.h / v, ew: q.ew / u, eh: q.eh / v, share: q.share } : { x: b.x, y: b.y, w: b.w, h: b.h, ew: 2 / S.sc, eh: 2 / S.sc, share: 0 }) });
    if (e.k == null) { refresh(); hint(e.text, true); return; } adopt(e); hint("算出来是" + (e.across ? "横向 ×" : " ×") + fx(e.k) + "，已经用上。" + (e.box.share < 0.5 ? "有些边看不清，看看蓝框贴准没有，没贴准就再框一次。" : t === "rect" ? "它要不是正方形，在下面改它真实的高除以宽。" : "它要不是正圆，在下面改它真实的高除以宽。"), e.box.share < 0.5);
  }

  const spot = e => { const r = $("over").getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / S.sc, 0, S.W), y: clamp((e.clientY - r.top) / S.sc, 0, S.H) }; };
  function grip(y, reach) { let b = null, d = reach / S.sc; for (const [q, , n] of grips()) if (Math.abs(q - y) < d) { d = Math.abs(q - y); b = n; } return b; }
  function pull(n, y) { const p = S.p; if (n === "y0") set({ y0: y, y1: Math.max(p.y1, y + 8) }); else if (n === "ramp") set({ ramp: y - p.y0 }); else set({ y1: y }); }
  function nearest(q) { let b = -1, d = 16 / S.sc; (S.pieces || []).forEach((r, i) => { for (let j = 2; j < r.length; j += 2) { const ax = r[j - 2], ay = r[j - 1], ux = r[j] - ax, uy = r[j + 1] - ay, t = clamp(((q.x - ax) * ux + (q.y - ay) * uy) / (ux * ux + uy * uy || 1), 0, 1), e = Math.hypot(q.x - ax - t * ux, q.y - ay - t * uy); if (e < d) { d = e; b = i; } } }); return b; }
  const O = $("over");
  O.addEventListener("pointerdown", e => {
    if (!S.W || S.rec || e.button > 0) return; const q = spot(e), t = S.tool; O.setPointerCapture(e.pointerId);
    if (!t) { S.drag = grip(q.y, e.pointerType === "touch" ? 26 : 13); return; }
    if (t === "line") { S.near = nearest(q); return; }
    if (t === "body") { S.eye = q; over(); return; }
    if (t === "gap") S.draft = Object.assign(S.draft || {}, { seg: { x: q.x, a: q.y, b: q.y } }); else S.draft = { sx: q.x, sy: q.y, box: { shape: t, x: q.x, y: q.y, w: 0, h: 0 } }; S.eye = q; over();
  });
  O.addEventListener("pointermove", e => {
    if (!S.W) return; const q = spot(e), t = S.tool, d = S.draft; if (S.drag) return pull(S.drag, q.y); O.style.cursor = t ? "crosshair" : grip(q.y, 13) ? "ns-resize" : "default";
    if (t === "line") { const n = nearest(q); if (n !== S.near) { S.near = n; over(); } O.style.cursor = n >= 0 ? "pointer" : "crosshair"; return; }
    if (!e.buttons) return; if (d && d.box && d.sx != null) d.box = { shape: t, x: Math.min(d.sx, q.x), y: Math.min(d.sy, q.y), w: Math.abs(q.x - d.sx), h: Math.abs(q.y - d.sy) }; if (d && d.seg) d.seg.b = q.y; if (t) { S.eye = q; over(); }
  });
  O.addEventListener("pointerup", e => {
    if (!S.W) return; const q = spot(e), t = S.tool, d = S.draft; S.eye = null; if (S.drag) { S.drag = null; return; } if (!t) return;
    if (t === "line") { const n = nearest(q); if (n < 0) { if (S.picked.length) { S.picked = []; const l = S.mine.find(m => m.kind === "line" && m.live); if (l) l.live = false; hint("重新点一条。"); } over(); return; } S.picked = S.picked.includes(n) ? S.picked.filter(i => i !== n) : S.picked.concat(n); over(); if (S.picked.length) ask({ do: "line", ids: S.picked }); return; }
    if (t === "body") { const pts = (d && d.pts || []).concat(q); if (pts.length < 3) { S.draft = { pts }; hint(["接着点膝盖中间。", "最后点脚底。"][pts.length - 1]); over(); return; } S.draft = null; const m = add({ kind: "body", at: pts.sort((a, b) => a.y - b.y) }); pick("body"); refresh(); hint(m.k == null ? m.text : "人体比例读数在下面，只当参考，没有自动用上。", m.k == null); return; }
    if (t === "gap") { const g = d && d.seg; if (!g || Math.abs(g.b - g.a) * S.sc < 8) { if (d) delete d.seg; over(); return; } const s = { x: g.x, a: Math.min(g.a, g.b), b: Math.max(g.a, g.b) }; if (!d.first) { S.draft = { first: s }; hint("第二段：在横线下面，拖过同样多的格子。"); over(); return; } const A = d.first.a < s.a ? d.first : s, B = A === s ? d.first : s, m = add({ kind: "gap", A, B }); pick("gap"); if (m.k != null) { adopt(m); hint("两段一比，是 ×" + fx(m.k) + "，已经用上。"); } else { refresh(); hint(m.text, true); } return; }
    if (!d || !d.box || d.box.w * S.sc < 12 || d.box.h * S.sc < 12) { S.draft = null; over(); return; } const b = d.box; if (t === "crop") { pick("crop"); trim(b); return; } pick(t); framed(t, b);
  });
  O.addEventListener("pointercancel", () => { S.drag = S.draft = S.eye = null; if (S.W) over(); }); O.addEventListener("pointerleave", () => { if (S.near >= 0 && S.tool === "line") { S.near = -1; over(); } });
  const B = $("tape"); B.addEventListener("pointerdown", e => { if (!S.W || S.view === "after") return; const y = (e.clientY - B.getBoundingClientRect().top) / S.sc; S.drag = grip(y, 24); if (S.drag) B.setPointerCapture(e.pointerId); }); B.addEventListener("pointermove", e => { const y = (e.clientY - B.getBoundingClientRect().top) / S.sc; if (S.drag) pull(S.drag, clamp(y, 0, S.H)); else B.style.cursor = S.W && S.view !== "after" && grip(y, 13) ? "ns-resize" : "default"; }); for (const n of ["pointerup", "pointercancel"]) B.addEventListener(n, () => { S.drag = null; });
  addEventListener("keydown", e => { if (e.key === "Escape" && S.tool) pick(S.tool); });
  $("tools").addEventListener("click", e => { const t = e.target.dataset.tool; if (t && S.W) pick(t); }); $("uncrop").onclick = () => { S.crop = null; start(); };
  $("kRange").oninput = e => { if (S.W) set({ k: +e.target.value }); }; const num = (id, f) => { $(id).onchange = e => { const v = parseFloat(e.target.value); if (isFinite(v) && S.W) set(f(v)); }; };
  num("kNum", k => ({ k })); num("y0Num", y0 => ({ y0 })); num("rampNum", ramp => ({ ramp })); num("y1Num", y1 => ({ y1 })); num("kxNum", kx => ({ kx })); $("resetBtn").onclick = () => { const v = S.all.verdict; if (v && v.state === "stretched") use(v.p, "auto"); else use(blank(), "none"); };
  function look(v) { S.view = v; for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === v); refresh(); } document.querySelector(".seg").onclick = e => { if (e.target.dataset.view) look(e.target.dataset.view); };
  addEventListener("resize", paint); if (document.fonts) document.fonts.ready.then(paint);

  /* ------------------------------------------------------------ opening things */
  const film = document.createElement("video"); film.playsInline = true; film.preload = "auto"; film.muted = true;
  function shrink() { const o = S.crop || { x: 0, y: 0, w: S.FW, h: S.FH }, x = S.pic.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(S.full, o.x, o.y, o.w, o.h, 0, 0, S.pic.width, S.pic.height); }
  /* begin with the whole picture, or with the piece that was cut out of it */
  function start() {
    const o = S.crop || { x: 0, y: 0, w: S.FW, h: S.FH }, s = Math.min(1, (S.kind === "video" ? 1100 : 1700) / Math.max(o.w, o.h)); S.W = o.w; S.H = o.h; S.pic.width = Math.max(2, Math.round(o.w * s)); S.pic.height = Math.max(2, Math.round(o.h * s)); S.ps = S.pic.height / o.h; shrink();
    settled(); S.p = blank(); S.by = "none"; S.mine = []; S.mark = S.draft = S.drag = S.eye = null; if (S.tool) pick(S.tool); hint(""); for (const id of ["y0Num", "rampNum", "y1Num"]) $(id).max = S.H; $("film").hidden = S.kind !== "video"; measure();
  }
  function trim(b) { const o = S.crop || { x: 0, y: 0 }, c = { x: Math.round(o.x + b.x), y: Math.round(o.y + b.y), w: Math.round(b.w), h: Math.round(b.h) }; if (c.w < 120 || c.h < 160) return hint("这块太小了，量不出来。", true); S.crop = c; start(); hint("只留下了这一块。"); }
  function take(full, w, h, o) { S.full = full; S.FW = w; S.FH = h; S.crop = null; S.demo = false; Object.assign(S, o); start(); if (scrollY > 200) scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" }); }
  const oops = t => { $("oops").textContent = t || ""; $("oops").hidden = !t; };
  const stop = () => { if (S.rec) S.rec(); film.pause(); if (film.src) { URL.revokeObjectURL(film.src); film.removeAttribute("src"); film.load(); } };
  async function open(f) {
    if (!f) return; oops(""); const name = (f.name || "画面").replace(/\.[^.]+$/, "");
    if (/^video\//.test(f.type) || /\.(mp4|mov|webm|m4v)$/i.test(f.name || "")) {
      stop(); film.onloadeddata = () => { film.onloadeddata = null; take(film, film.videoWidth, film.videoHeight, { kind: "video", name, info: null }); }; film.onerror = () => { if (film.src) oops("这个视频浏览器打不开。常见的 MP4（H.264）和 WebM 可以。"); }; film.src = URL.createObjectURL(f) + "#t=0.1"; film.load(); return;
    }
    let info = null, pic = null; try { info = AF.fileInfo(new Uint8Array(await f.slice(0, 1 << 20).arrayBuffer())); } catch (e) { /* only a hint is lost */ }
    try { pic = await createImageBitmap(f, { imageOrientation: "from-image" }); } catch (e) { pic = await new Promise(r => { const i = new Image(), u = URL.createObjectURL(f); i.onload = () => r(i); i.onerror = () => { URL.revokeObjectURL(u); r(null); }; i.src = u; }); }
    if (!pic) return oops(info && info.type === "HEIC" ? "这是 HEIC 格式，只有 Safari 能直接打开。先转成 JPG 再试。" : "这个文件打不开。换成 JPG、PNG 或 WebP 再试。"); const w = pic.width || pic.naturalWidth, h = pic.height || pic.naturalHeight; if (Math.min(w, h) < 120) return oops("这张图太小了，量不出来。"); stop(); take(pic, w, h, { kind: "image", name, info });
  }
  $("openBtn").onclick = () => $("file").click(); $("file").onchange = e => { open(e.target.files[0]); e.target.value = ""; };
  let deep = 0; addEventListener("dragover", e => e.preventDefault()); addEventListener("dragenter", () => { deep++; $("stage").classList.add("drop"); }); addEventListener("dragleave", () => { if (--deep <= 0) { deep = 0; $("stage").classList.remove("drop"); } }); addEventListener("drop", e => { e.preventDefault(); deep = 0; $("stage").classList.remove("drop"); open(e.dataTransfer.files[0]); });
  addEventListener("paste", e => { const f = [...(e.clipboardData ? e.clipboardData.files : [])][0]; if (f) { e.preventDefault(); open(f); } });

  /* ------------------------------------------------------------ video */
  const clock = t => { t = Math.max(0, t || 0); return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0"); };
  function bar() { const d = film.duration || 0; if (document.activeElement !== $("seek") || !film.paused) $("seek").value = d ? film.currentTime / d * 1000 : 0; $("timeTxt").textContent = clock(film.currentTime) + " / " + clock(d); $("playBtn").textContent = film.paused || S.watch ? "播放" : "暂停"; }
  film.addEventListener("seeked", () => { if (S.kind === "video" && !S.watch) { shrink(); paint(); bar(); } }); for (const n of ["play", "pause", "loadeddata", "durationchange"]) film.addEventListener(n, bar); let shown = 0; (function loop(t) { if (S.kind === "video" && !S.watch && !film.paused && !film.ended && !(S.rec && t - shown < 200)) { shown = t; shrink(); paint(); bar(); } requestAnimationFrame(loop); })(0); // while recording, the screen can wait
  $("playBtn").onclick = () => { if (S.rec) return; if (film.paused) film.play().catch(() => {}); else film.pause(); }; $("seek").oninput = e => { if (!S.rec && film.duration) film.currentTime = e.target.value / 1000 * film.duration; }; $("againBtn").onclick = () => { film.pause(); shrink(); measure(); };

  /* ------------------------------------------------------------ saving */
  async function save(blob, name) {
    if (!blob) return "none"; if (window.claude && window.claude.use) { try { const d = await window.claude.use("downloads"); if (!d) return "none"; await d.save({ filename: name, data: blob }); return "ok"; } catch (e) { return e && e.code === "declined" ? "no" : "none"; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); return "ok";
  }
  const told = r => { $("saveMsg").textContent = r === "none" ? "这个页面所在的地方不让存文件。把网页下载下来自己打开就能存。" : r === "no" ? "没有存。" : "存好了。这是按估计的倍数压回去的，不是原片。"; };
  const label = () => (S.name || "画面").replace(/[\\/:*?"<>|]/g, "_").slice(0, 60) + "-还原x" + fx(S.p.k); const file = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
  $("saveBtn").onclick = async () => { // at the picture's own resolution, as far as the browser's canvas goes
    const p = S.p, w = S.W / p.kx, h = AF.unmapY(S.H, p), cap = /iP(hone|ad|od)|Mac.*Mobile/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)) ? 16e6 : 12e7, s = Math.min(1, Math.sqrt(cap / (w * h))), c = document.createElement("canvas"), o = S.crop || { x: 0, y: 0, w: S.FW, h: S.FH }; c.width = Math.round(w * s); c.height = Math.round(h * s); restore(c.getContext("2d"), S.full, o, p, s); const big = c.width * c.height > 3e6; told(await save(await file(c, big ? "image/jpeg" : "image/png", 0.95), label() + (big ? ".jpg" : ".png")));
  };
  $("saveCmp").onclick = async () => { settled(); // both pictures with the ruler between them and the verdict on top
    const sc = Math.min(1500 / S.H, 1200 / S.W), H = S.H * sc, w1 = S.W * sc, w2 = w1 / S.p.kx, z = 1.75, tw = 260, pad = 48, head = 230, c = document.createElement("canvas"), F = '"PingFang SC", "Microsoft YaHei", sans-serif', all = w1 + tw + w2; c.width = Math.round(Math.max(1180, all + 2 * pad)); c.height = Math.round(head + 40 + H + 90); const x = c.getContext("2d"), L = (c.width - all) / 2;
    x.fillStyle = "#231a1f"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = mix(RUBBER, PALE, 0); x.fillRect(0, 0, c.width, head);
    // the factor, its lower half pulled by itself, as on the page
    const d = document.createElement("canvas"), y = d.getContext("2d"), T = 118; d.width = 400; d.height = T * 1.2; y.font = "800 " + T * 1.38 + "px " + NUM; y.fillStyle = INK; y.textBaseline = "alphabetic"; const n = fx(S.p.k), nw = y.measureText(n).width, half = T * 0.56, low = T * 1.06 - half, tall = (half + low * clamp(S.p.k, 0.6, 2)), top = (head - tall) / 2 + 4; y.fillText(n, 4, T * 1.02); x.drawImage(d, 0, 0, d.width, half, c.width - pad - nw, top, d.width, half); x.drawImage(d, 0, half, d.width, low, c.width - pad - nw, top + half - 0.5, d.width, low * clamp(S.p.k, 0.6, 2));
    x.fillStyle = INK; x.textBaseline = "alphabetic"; const room = c.width - 3 * pad - nw; let q = 62; const t = $("head").textContent; do { q -= 2; x.font = "800 " + q + "px " + F; } while (x.measureText(t).width > room && q > 26); x.fillText(t, pad, 112); x.font = "500 28px " + F; x.fillText("左边原图，右边还原。刻度每一格代表同样的真实长度。", pad, 164, room);
    x.save(); x.translate(L, head + 40); x.imageSmoothingQuality = "high"; x.drawImage(S.pic, 0, 0, w1, H); x.translate(w1, 0); x.save(); x.scale(z, z); tape(x, tw / z, sc / z, "both", true); x.restore(); x.translate(tw, 0); restore(x, S.pic, { x: 0, y: 0, w: S.pic.width, h: S.pic.height }, scaled(S.p, S.ps), H / S.pic.height); x.restore();
    x.fillStyle = "#f3e6e8"; x.font = "500 26px " + F; x.textAlign = "left"; x.textBaseline = "alphabetic"; x.fillText("用还原尺估计的，不是原片。", pad, c.height - 34); told(await save(await file(c, "image/jpeg", 0.92), label() + "-对比.jpg"));
  };
  /* The film is played once, and every frame drawn again, restored, on a canvas of its own at the film's own size: the ones on
     the screen are smaller. A computer that cannot keep up begins again one size down. */
  $("saveVid").onclick = () => {
    const say = t => { $("saveMsg").textContent = t; }; if (S.rec) return S.rec(); if (S.kind !== "video" || S.watch) return; if (!$("after").captureStream || !window.MediaRecorder) return say("这个浏览器录不了画面。桌面版 Chrome 或 Edge 可以。");
    const mime = ["video/mp4;codecs=avc1.640033,mp4a.40.2", "video/mp4;codecs=avc1.640033,opus", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find(m => MediaRecorder.isTypeSupported(m)); if (!mime) return say("这个浏览器没有能用的录制格式。");
    const p = S.p, o = S.crop || { x: 0, y: 0 }, W = S.W, H = S.H, w = W / p.kx, h = AF.unmapY(H, p), raw = document.createElement("canvas"), xr = raw.getContext("2d"), even = v => 2 * Math.floor(v / 2); raw.width = W; raw.height = H; let sound = []; try { const f = film.captureStream || film.mozCaptureStream; if (f) sound = f.call(film).getAudioTracks(); } catch (e) { /* no sound then */ }
    const roll = s => {
      const c = document.createElement("canvas"), x = c.getContext("2d", { alpha: false }), got = []; let rec, on = true, drawn = 0, first = null; c.width = even(w * s); c.height = even(h * s); // H.264 wants even sizes
      const st = c.captureStream(0), tr = st.getVideoTracks()[0], draw = () => { xr.drawImage(film, o.x, o.y, W, H, 0, 0, W, H); restore(x, raw, { x: 0, y: 0, w: W, h: H }, p, s); (tr.requestFrame ? tr : st).requestFrame(); }; for (const t of sound) st.addTrack(t);
      try { rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: Math.round(clamp(c.width * c.height * 6, 4e6, 16e6)) }); } catch (e) { S.rec = null; tools(); return say("录制没能开始：" + e.message); }
      const off = then => { if (!on) return; on = false; film.removeEventListener("ended", end); film.pause(); rec.onstop = then; if (rec.state !== "inactive") rec.stop(); else then(); }, end = () => off(async () => { S.rec = null; $("saveVid").textContent = "录还原后的视频"; film.muted = true; tools(); told(got.length ? await save(new Blob(got, { type: mime.split(";")[0] }), label() + (/mp4/.test(mime) ? ".mp4" : ".webm")) : "none"); });
      const next = (now, m) => { if (!on) return; if (m) { drawn++; if (!first) first = m; else if (s > 0.5 && m.mediaTime - first.mediaTime > 1.2 && m.mediaTime - first.mediaTime < 2.4 && drawn < 0.7 * (m.presentedFrames - first.presentedFrames + 1)) return off(() => roll(s * 0.7)); } draw(); if (film.requestVideoFrameCallback) film.requestVideoFrameCallback(next); else requestAnimationFrame(() => next()); };
      rec.ondataavailable = e => { if (e.data && e.data.size) got.push(e.data); }; rec.onerror = end; S.rec = end; $("saveVid").textContent = "停下并保存"; say("正在录，视频多长就录多久，大小 " + c.width + "×" + c.height + "。录的时候别切走。"); film.addEventListener("ended", end); film.pause(); film.muted = false; tools();
      const go = () => { film.removeEventListener("seeked", go); if (!on) return; draw(); rec.start(250); next(); film.play().catch(() => { film.muted = true; film.play().catch(end); }); }; if (film.currentTime < 0.01) go(); else { film.addEventListener("seeked", go); film.currentTime = 0; }
    };
    roll(Math.min(1, Math.sqrt(2.6e6 / (w * h))));
  };

  /* ------------------------------------------------------------ the built-in example */
  function example() {
    const W = 900, H = 1500, c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }); c.width = W; c.height = H; let seed = 7; const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, poly = (a, col) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i < a.length; i += 2) x[i ? "lineTo" : "moveTo"](a[i], a[i + 1]); x.fill(); }, floor = 1110;
    x.fillStyle = "#8a8f8c"; x.fillRect(0, 0, W, floor); for (let j = 0; j < 47; j++) for (let i = -1; i < 12; i++) { const v = 168 + R() * 30; x.fillStyle = `rgb(${v},${v + 3},${v - 4})`; x.fillRect(i * 84 + (j % 2 ? 42 : 0) + 1.5, j * 24 + 2, 81, 21); }
    poly([0, floor, W, floor, W, H, 0, H], "#b08d6c"); x.strokeStyle = "rgba(70,45,30,.55)"; x.lineWidth = 3; for (let i = -9; i <= 9; i++) { x.beginPath(); x.moveTo(W / 2 + i * 62, floor); x.lineTo(W / 2 + i * 172, H); x.stroke(); } x.fillStyle = "#e8e2d8"; x.fillRect(0, floor - 26, W, 26);
    x.fillStyle = "#6d7370"; x.fillRect(690, 880, 92, 92); x.fillStyle = "#f7f6f2"; x.fillRect(695, 885, 82, 82); x.fillStyle = "#3a3a3c"; x.fillRect(718, 908, 7, 16); x.fillRect(747, 908, 7, 16); x.fillRect(732, 938, 8, 14); // a socket: a true square
    x.lineCap = "round"; x.strokeStyle = "#5b3a24"; x.lineWidth = 17; x.beginPath(); x.moveTo(96, 330); x.lineTo(236, 1330); x.stroke(); x.strokeStyle = "#9a6b45"; x.lineWidth = 9; x.beginPath(); x.moveTo(96, 330); x.lineTo(236, 1330); x.stroke(); poly([196, 1318, 276, 1306, 296, 1392, 206, 1406], "#d9a441"); // a broom: a true straight line
    const g = x.createRadialGradient(742, 1262, 10, 760, 1285, 78); g.addColorStop(0, "#ff9f7a"); g.addColorStop(1, "#c9502d"); x.fillStyle = "rgba(60,35,25,.3)"; x.beginPath(); x.ellipse(765, 1360, 74, 14, 0, 0, 7); x.fill(); x.fillStyle = g; x.beginPath(); x.arc(760, 1285, 74, 0, 7); x.fill(); // a ball: a true circle
    const s = "#d79f7e", cx = 470; x.fillStyle = "rgba(60,35,25,.28)"; x.beginPath(); x.ellipse(cx, 1392, 120, 16, 0, 0, 7); x.fill(); poly([406, 900, 464, 900, 456, 1366, 420, 1366], s); poly([476, 900, 534, 900, 520, 1366, 484, 1366], s); poly([412, 1356, 462, 1356, 466, 1396, 396, 1396], "#2b2b33"); poly([478, 1356, 528, 1356, 544, 1396, 474, 1396], "#2b2b33"); x.strokeStyle = s; x.lineWidth = 25; x.beginPath(); x.moveTo(398, 600); x.lineTo(372, 896); x.moveTo(542, 600); x.lineTo(568, 896); x.stroke(); poly([392, 566, 548, 566, 534, 800, 406, 800], "#f4f1ea"); poly([400, 790, 540, 790, 562, 990, 378, 990], "#2f5d8a"); x.fillStyle = s; x.fillRect(454, 512, 32, 60); x.beginPath(); x.ellipse(cx, 452, 50, 66, 0, 0, 7); x.fill(); x.fillStyle = "#2a2422"; x.beginPath(); x.ellipse(cx, 424, 54, 46, 0, Math.PI, 0); x.fill(); x.fillRect(416, 420, 16, 110); x.fillRect(508, 420, 16, 110);
    const d = x.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (R() + R() + R() - 1.5) * 13; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); // grain, as in any photo
    const y0 = 850, k = 1.45, b = document.createElement("canvas"); b.width = W; b.height = Math.round(y0 + (H - y0) * k); const z = b.getContext("2d"); z.imageSmoothingQuality = "high"; z.drawImage(c, 0, 0, W, y0, 0, 0, W, y0); z.drawImage(c, 0, y0, W, H - y0, 0, y0, W, b.height - y0); return b;
  }
  $("demoBtn").onclick = () => { oops(""); stop(); const c = example(); take(c, c.width, c.height, { kind: "image", name: "示例", info: null, demo: true }); };
  window.__ruler = { S, open, use, set, pick, look, measure, take }; $("demoBtn").onclick();
})();
