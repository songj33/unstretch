/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* The measuring runs here, away from the page, so that dragging and drawing stay smooth. The page
   sends the picture as grey rows at its own resolution; answers go back ruler by ruler. */
(function (self) {
  "use strict";
  const AF = self.AF; let G = null, W = 0, H = 0, job = 0, all = null, film = null, small = null, seen = 0;
  const plain = o => JSON.parse(JSON.stringify(o, (k, v) => k && k[0] === "_" ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v));
  const send = o => self.postMessage(Object.assign({ job }, o));

  const act = {
    open(m) { W = m.w; H = m.h; G = new Uint8Array(W * H); all = film = small = null; seen = 0; },
    rows(m) { G.set(new Uint8Array(m.g), m.y * W); },
    /* One more frame of a film, twice: the whole of it small (sw x sh) for the shake, and, for some, at its own resolution for the
       pixel trace (w: its width, which may be only the middle of the picture). t: its time in seconds. */
    frame(m) {
      if (!film) { film = AF.trace.film.begin(m.w, H); small = AF.shake.begin(m.sw, m.sh); } if (m.g) { AF.trace.film.add(film, new Uint8Array(m.g)); film.frames[film.frames.length - 1].t = m.t; } AF.shake.add(small, new Uint8Array(m.s), m.t); send({ step: "frame", n: ++seen });
    },
    run(m) {
      if (film) film.frames.sort((a, b) => a.t - b.t);
      all = AF.detect.run(G, W, H, Object.assign({ film, small }, m.opt), (step, now) => { const r = { verdict: now.verdict }; for (const n of ["trace", "shake", "lines", "repeat"]) if (now[n]) r[n] = now[n]; send({ step, all: plain(r) }); });
      const F = all._lines; send({ step: "done", pieces: AF.lines.draw(F), against: all.verdict.p ? AF.lines.weigh(F, all.verdict.p).each.map(v => Math.round(v * 10) / 10) : null });
    },
    /* the person picked pieces of an edge that is straight in reality */
    line(m) { send({ step: "line", ids: m.ids, fit: plain(AF.lines.fit(all._lines, m.ids)) }); }
  };
  self.onmessage = e => { const m = e.data; if (m.job != null) job = m.job; try { act[m.do](m); } catch (err) { send({ step: "error", what: m.do, message: String(err && err.message || err) }); } };
})(typeof self !== "undefined" ? self : globalThis);
