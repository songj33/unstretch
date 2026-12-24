/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* Runs the automatic rulers, three for a picture and four for a film, and turns their readings into one verdict. No DOM.

   Three possible verdicts, on purpose:
     stretched   at least one ruler measured it and no other ruler objects
     clean       patterns or straight lines run undisturbed through the middle of the picture
     unknown     nothing here can tell; "no trace found" is never taken as "not stretched"
   When two rulers contradict each other the verdict stays unknown and both readings are shown. It
   also stays unknown when the picture was enlarged for certain but the rows above are too smooth to
   tell whether only the lower part was, or all of it. */
(function (root) {
  "use strict";
  const AF = root.AF || (root.AF = {});
  const D = AF.detect = {};
  const near = (a, b, t) => Math.abs(a / b - 1) <= t;
  const mid = r => r.y0 + (r.ramp || 0) / 2;
  /* two readings of one and the same stretch? t: how far apart the middle of the fade may be */
  const same = (a, b, h, t) => a.curve || b.curve ? AF.apart(a, b, h) < 3 * t * Math.max(h - AF.unmapY(h, a), h - AF.unmapY(h, b)) : near(a.k, b.k, 0.06) && Math.abs(mid(a) - mid(b)) < t * h;

  /* Run one ruler after the other; tell(name, all) is called after each so a page can show it at once.
     g: grey Uint8Array/Float32Array at the picture's own resolution. */
  D.run = function (g, w, h, opt, tell) {
    opt = opt || {}; const all = { w, h, opt }, say = n => { all.verdict = D.fuse(all); if (tell) tell(n, all); }, clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
    let t = clock();
    if (opt.video) { all.trace = AF.trace.film.read(opt.film || AF.trace.film.begin(w, h)); all.trace.ms = clock() - t; say("trace"); t = clock();
      all._tracks = opt.small ? AF.shake.tracks(opt.small) : null; all.shake = AF.shake.read(all._tracks, h); all.shake.ms = clock() - t; say("shake"); t = clock(); }
    else { const a = AF.trace.begin(w, h); AF.trace.tile(a, g, 0, h); const crushed = opt.quality > 0 && opt.quality < 72; all.trace = AF.trace.analyse(a, crushed); if (crushed) { all.trace.sure = all.trace.clear = false; all.trace.crushed = true; } all.trace.ms = clock() - t; say("trace"); t = clock(); }
    const L = AF.lines.find(g, w, h); all.lines = AF.lines.solve(L); all.lines.ms = clock() - t; all._lines = L; say("lines"); t = clock();
    const R = AF.repeat.find(g, w, h); all.repeat = AF.repeat.solve(R); all._repeat = R; if (!all.repeat.found && !(all.trace && all.trace.sure)) all.repeat.limit = AF.repeat.limits(R); all.repeat.ms = clock() - t; say("repeat");
    return all;
  };

  /* Do the other rulers go along with this stretch? */
  function second(all, c) {
    const o = { lines: 0, repeat: 0, shake: 0 };
    if (all._lines && all._lines.list.length) { const v = AF.lines.weigh(all._lines, c); o.lines = v.v > 5 && v.yes >= 2 ? 1 : v.v < -8 && v.no >= 2 * v.yes + 1 ? -1 : 0; }
    if (all._repeat && all.repeat && c.from !== "repeat" && all.repeat.cols >= 4) { const v = AF.repeat.weigh(all._repeat, c), n = all.repeat.cols; if (all.repeat.found && same(Object.assign({}, all.repeat, { y1: all.h }), c, all.h, 0.07)) o.repeat = 1; else if (v.v < -12 && v.no >= 4 && v.no > 0.4 * n && !v.yes) o.repeat = -1; }
    if (all._tracks && c.from !== "shake") o.shake = all.shake.found && same(Object.assign({}, all.shake), c, all.h, 0.07) ? 1 : AF.shake.weigh(all._tracks, c, all.h);
    return o;
  }
  D.fuse = function (all) {
    const h = all.h, T = all.trace, R = all.repeat, L = all.lines, K = all.shake, cs = [], out = { state: "unknown", p: null, level: 0, from: [], against: [], why: "", rival: 0 };
    const shape = c => ({ y0: Math.round(c.y0), y1: Math.round(c.y1), k: c.k, ramp: Math.round(c.ramp || 0), kx: 1, curve: c.curve }), alike = (a, b) => same(a, b, h, 0.1);
    // a second reading of the pixels that explains them nearly as well
    const other = () => { const q = T.ranked && T.ranked[1]; if (!q) return; if (near(q.s, T.k, 0.015)) { out.vague = true; return; } out.rival = q.s; out.rivalP = q.p ? shape(q.p) : null; };
    // each reading starts with the weight its own ruler earned on test pictures; the others add or take away
    if (T && T.found) cs.push({ from: "trace", k: T.k, y0: T.y0, ramp: T.ramp, y1: T.y1, curve: T.curve, w: T.sure ? (T.margin >= 7 ? 4 : 3) : T.clear ? 2.5 : 1 });
    if (R && R.found) cs.push({ from: "repeat", k: R.k, y0: R.y0, ramp: R.ramp, y1: h, w: R.sure ? 3.5 : 1.5 });
    if (K && (K.found || K.hint)) cs.push({ from: "shake", k: K.k, y0: K.y0, ramp: K.ramp, y1: K.y1, w: K.sure ? 3.5 : K.found ? 2.5 : 1 });
    // the pixels give the factor to a hair, but where rows are too smooth not the start; the shake sees the start
    { const t = cs.find(c => c.from === "trace"), k = cs.find(c => c.from === "shake"); if (t && k && T.clear && near(t.k, k.k, 0.04) && (T.blind || T.back.lo < t.y0 - 0.12 * h) && !alike(t, k)) { t.y0 = k.y0; t.ramp = k.ramp; t.y1 = k.y1; delete t.curve; t.led = true; } }
    for (const c of cs) { const s = second(all, c); c.s = s; if (s.lines > 0) c.w += 1; if (s.lines < 0) { c.w -= 2; c.no = "lines"; } if (s.repeat > 0) c.w += 1.5; if (s.repeat < 0) { c.w -= 2; c.no = "repeat"; } if (s.shake > 0) c.w += 1.5; if (s.shake < 0) { c.w -= 2; c.no = "shake"; } }
    // the pixel trace often leaves two factors open; if one of them is what the patterns or the shake measure, that settles it
    const t = cs.find(c => c.from === "trace"), r = cs.find(c => c.from === "repeat") || cs.find(c => c.from === "shake");
    if (T && T.clear && T.ranked && r && !(t && near(t.k, r.k, 0.03))) { const q = T.ranked.find(x => near(x.s, r.k, r.from === "shake" ? 0.03 : 0.02)); if (q && !T.sure) { r.w += 1.5; r.k = q.s; r.both = true; if (t) cs.splice(cs.indexOf(t), 1); } }
    cs.sort((a, b) => b.w - a.w); const a = cs[0], kin = a ? cs.slice(1).filter(b => alike(a, b)) : [], b = a && cs.slice(1).find(b => b.w >= 2.4 && !alike(a, b));
    if (a && a.w >= 2.4) {
      out.from = [a.from]; out.p = shape(a);
      const alone = a.from === "trace" && a.s.repeat <= 0 && a.s.lines <= 0 && a.s.shake <= 0 && !a.both && !kin.length; if (a.from === "trace" && !T.sure) other();
      if (b) { out.why = "conflict"; out.other = Object.assign(shape(b), { from: b.from }); return out; }
      if (alone && T.blind) { out.why = "blind"; return out; }                      // rows were enlarged for certain, but nothing above the start could have shown it
      out.loose = alone && T.y0 - T.back.lo > 0.12 * h; out.state = "stretched"; const say = n => { if (!out.from.includes(n)) out.from.push(n); }; if (a.both) say("trace"); for (const c of kin) say(c.from); if (a.s.repeat > 0) say("repeat"); if (a.s.shake > 0) say("shake"); if (a.s.lines > 0) say("lines");
      out.level = out.from.length > 1 || a.w >= 4 ? 3 : a.w >= 3 ? 2 : 1;
      // what the patterns alone cannot settle: a factor still growing where they end, and one mixed up with a tilted camera
      if (a.from === "repeat" && !a.both && !out.from.includes("trace")) { out.least = !!R.open; out.slant = R.slant > 0.045; if (out.least || out.slant) out.level = Math.min(out.level, 2); }
      if (out.level > 1) { out.rival = 0; out.vague = false; } if (a.from === "trace" && T.vague && !out.rival) out.vague = true;                                             // otherwise: stretched for certain, but by one of two factors
      return out;
    }
    if (a) { out.p = shape(a); out.from = [a.from]; out.why = a.no ? "objection" : "weak"; if (a.from === "trace") other(); if (a.no) out.against = [a.no]; }
    if (T && T.whole && T.whole.sure) out.whole = T.whole.k;
    // proof of the opposite: rows through which even patterns or straight lines run undisturbed
    const rows = []; for (const [n, l] of [["shake", K && K.limit], ["repeat", R && R.limit], ["lines", L && L.limit]]) if (l) for (const q of l) rows.push({ y: q.y, by: n, k: q.k, ok: q.k <= (n === "shake" ? 1.15 : 1.08) });
    const good = rows.filter(q => q.ok).sort((p, q) => p.y - q.y);
    if (good.length) {
      // the longest unbroken run of such rows
      const run = []; let cur = []; for (const q of good) { if (cur.length && q.y - cur[cur.length - 1].y > 0.045 * h) { run.push(cur); cur = []; } cur.push(q); } run.push(cur); run.sort((p, q) => q[q.length - 1].y - q[0].y - p[p.length - 1].y + p[0].y);
      const c = run[0]; out.clearFrom = Math.round(c[0].y); out.clearTo = Math.round(c[c.length - 1].y); out.clearBy = Array.from(new Set(c.map(q => q.by))); out.upTo = Math.max(1.08, ...c.map(q => q.k)); out.cleared = Math.max(0, Math.min(out.clearTo, 0.7 * h) - Math.max(out.clearFrom, 0.3 * h)) / (0.4 * h);
      if (!a && out.cleared > 0.93) { out.state = "clean"; out.level = out.clearBy.length > 1 ? 3 : 2; }
    }
    return out;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = AF;
})(typeof globalThis !== "undefined" ? globalThis : this);
