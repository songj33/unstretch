#!/usr/bin/env node
/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only

   Score the automatic rulers against a folder made by tools/make_dataset.py.

       node tools/evaluate.js data/gen          one line per kind of picture
       node tools/evaluate.js data/gen --list   and every picture that was answered

   right = factor within 2% (5% where only drawn bricks or tiles can tell). On an untouched picture
   any "stretched" is a false alarm, on a stretched one any "clean" is a miss. */
const fs = require("fs"), path = require("path"), os = require("os"), { fork } = require("child_process");
const AF = require("../src/core.js"); for (const n of ["trace", "bend", "lines", "repeat", "file", "detect"]) require("../src/" + n + ".js");

function readPGM(file) {
  const b = fs.readFileSync(file), tok = []; let pos = 0;
  while (tok.length < 4) { while (b[pos] === 0x23) { while (b[pos] !== 0x0a) pos++; pos++; } const s = pos; while (b[pos] > 0x20) pos++; tok.push(b.toString("ascii", s, pos)); pos++; }
  return { w: +tok[1], h: +tok[2], g: new Uint8Array(b.buffer, b.byteOffset + pos, tok[1] * tok[2]) };
}
if (process.send) {
  process.on("message", ({ dir, labels }) => { for (const L of labels) { const im = readPGM(path.join(dir, L.id + ".pgm")), info = AF.fileInfo(new Uint8Array(fs.readFileSync(path.join(dir, L.id + ".jpg")))), t = Date.now(), v = AF.detect.run(im.g, im.w, im.h, { quality: info.quality }).verdict; process.send({ L, v, ms: Date.now() - t }); } process.disconnect(); });
} else {
  const dir = process.argv[2] || "data/gen", labels = JSON.parse(fs.readFileSync(path.join(dir, "labels.json"), "utf8")), n = Math.min(labels.length, Math.max(1, os.cpus().length)), got = []; let left = n;
  for (let i = 0; i < n; i++) { const c = fork(__filename); c.on("message", m => got.push(m)); c.on("exit", () => { if (!--left) report(got); }); c.send({ dir, labels: labels.filter((l, j) => j % n === i) }); }
}
function report(got) {
  const right = q => q.v.p && Math.abs(q.v.p.k / q.L.k - 1) <= (q.L.source.wall ? 0.05 : 0.02), groups = {}, pad = (s, n) => String(s).padEnd(n), mid = a => a.length ? a.sort((x, y) => x - y)[a.length >> 1] : NaN;
  for (const q of got.sort((a, b) => a.L.id < b.L.id ? -1 : 1)) {
    const L = q.L, key = (L.source.wall ? "drawn, " + L.source.wall : "photo") + (L.tilt ? ", tilted" : "") + (L.resized === false ? ", saved once" : "") + (L.control ? ", untouched" : L.ramp ? ", gradual" : ", one cut"), G = groups[key] || (groups[key] = { n: 0, said: 0, right: 0, wrong: 0, open: 0, clean: 0, no: 0, dy: [], ms: [] }), v = q.v; G.n++; G.ms.push(q.ms);
    if (v.state === "stretched") { G.said++; if (v.level < 2) G.open++; else if (!L.control) { G[right(q) ? "right" : "wrong"]++; if (right(q)) G.dy.push(Math.abs(v.p.y0 + v.p.ramp / 2 - L.y0 - (L.ramp || 0) / 2)); } } else G[v.state === "clean" ? "clean" : "no"]++;
    if (process.argv.includes("--list") && v.p) console.log(L.id + "  truth " + (L.control ? "untouched" : "×" + L.k + " from " + L.y0 + (L.ramp ? " over " + L.ramp : "")) + "   answer " + v.state + " ×" + v.p.k.toFixed(3) + " from " + v.p.y0 + (v.p.ramp ? " over " + v.p.ramp : "") + "  by " + v.from.join("+") + (v.why ? " (" + v.why + ")" : ""));
  }
  console.log(pad("pictures", 36) + ["n", "stretched", "right", "wrong", "not sure", "clean", "can't tell", "start off by", "ms"].map(s => pad(s, 13)).join(""));
  for (const k of Object.keys(groups).sort()) { const G = groups[k], num = (v, d) => isFinite(v) ? v.toFixed(d) : "–"; console.log(pad(k, 36) + [G.n, G.said, G.right, G.wrong, G.open, G.clean, G.no, num(mid(G.dy), 0), num(mid(G.ms), 0)].map(s => pad(s, 13)).join("")); }
  console.log("\nstretched = right + wrong + not sure (stretched for certain, but the factor is left open or needs a second look)");
}
