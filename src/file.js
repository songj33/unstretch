/* 还原尺 unstretch — Copyright (C) 2026 songj33
   SPDX-License-Identifier: GPL-3.0-only */
/* What the file itself says about its own history: how hard it was compressed, how big it is, and the
   name of the program that saved it. Not proof of anything, but it tells whether the pixel trace has
   a chance, and what to ask for. Location, dates and serial numbers are never read. No DOM. */
(function (root) {
  "use strict";
  const AF = root.AF || (root.AF = {});
  const STD = [16, 11, 12, 14, 12, 10, 16, 14, 13, 14, 18, 17, 16, 19, 24, 40, 26, 24, 22, 22, 24, 49, 35, 37, 29, 40, 58, 51, 61, 60, 57, 51, 56, 55, 64, 72, 92, 78, 64, 68, 87, 69, 55, 56, 80, 109, 81, 87, 95, 98, 103, 104, 103, 62, 77, 113, 121, 112, 100, 120, 92, 101, 103, 99];  // the usual brightness table, in the order files store it

  const text = (b, a, n) => { let s = ""; for (let i = a; i < Math.min(b.length, a + n); i++) s += String.fromCharCode(b[i]); return s; };
  function utf8(b, a, n) { const cut = b.subarray(a, Math.min(b.length, a + n)); try { return new TextDecoder("utf-8", { fatal: true }).decode(cut); } catch (e) { try { return new TextDecoder("gbk").decode(cut); } catch (e2) { return text(b, a, n); } } }
  const tidy = s => String(s || "").replace(/\0[\s\S]*$/, "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

  /* The save quality a standard encoder would have used for this table (1..100). */
  function quality(t) {
    let best = 0, bd = 1e9; for (let q = 1; q <= 100; q++) { const s = q < 50 ? 5000 / q : 200 - 2 * q; let d = 0; for (let i = 0; i < 64; i++) d += Math.abs(Math.max(1, Math.min(255, Math.floor((s * STD[i] + 50) / 100))) - t[i]); if (d < bd) { bd = d; best = q; } } return best;
  }
  function tiff(b, a, n, out) {
    if (n < 14) return; const le = b[a] === 0x49, u16 = p => le ? b[p] | b[p + 1] << 8 : b[p] << 8 | b[p + 1], u32 = p => le ? (b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24) >>> 0 : (b[p] << 24 | b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3]) >>> 0, end = a + n;
    const d = a + u32(a + 4); if (d + 2 > end) return; const c = Math.min(80, u16(d));
    for (let i = 0; i < c; i++) { const e = d + 2 + 12 * i; if (e + 12 > end) return; const tag = u16(e), key = { 0x010f: "make", 0x0110: "model", 0x0131: "software" }[tag]; if (!key || u16(e + 2) !== 2) continue; const len = u32(e + 4), p = len <= 4 ? e + 8 : a + u32(e + 8); if (p + len <= end && len < 400) { const v = tidy(utf8(b, p, len)); if (v && !out[key]) out[key] = v; } }
  }
  function xmp(s, out) { const m = /xmp:CreatorTool(?:="([^"]*)"|>([^<]*)<)/.exec(s); if (m && !out.software) out.software = tidy(m[1] || m[2]); }

  AF.fileInfo = function (b) {
    const out = { type: "", quality: 0, software: "", make: "", model: "", w: 0, h: 0 }; if (!b || b.length < 32) return out;
    if (b[0] === 0xff && b[1] === 0xd8) {
      out.type = "JPEG"; let p = 2;
      while (p + 4 < b.length) {
        if (b[p] !== 0xff) { p++; continue; } const m = b[p + 1]; if (m === 0xff) { p++; continue; } if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 1) { p += 2; continue; } if (m === 0xda || m === 0xd9) break;
        const n = b[p + 2] << 8 | b[p + 3], a = p + 4, e = Math.min(b.length, p + 2 + n);
        if (m === 0xdb) { let q = a; while (q < e) { const id = b[q] & 15, wide = b[q] >> 4; q++; const t = []; for (let i = 0; i < 64; i++) { t.push(wide ? b[q] << 8 | b[q + 1] : b[q]); q += wide ? 2 : 1; } if (id === 0 && !out.quality && t[63] != null) out.quality = quality(t); } }
        else if (m === 0xe1 && text(b, a, 4) === "Exif") tiff(b, a + 6, e - a - 6, out); else if (m === 0xe1 && text(b, a, 28).indexOf("ns.adobe.com/xap") >= 0) xmp(utf8(b, a, e - a), out);
        else if (m === 0xed && text(b, a, 9) === "Photoshop" && !out.software) out.software = "Photoshop";
        else if (m >= 0xc0 && m <= 0xc2) { out.h = b[a + 1] << 8 | b[a + 2]; out.w = b[a + 3] << 8 | b[a + 4]; }
        p += 2 + n;
      }
    } else if (b[0] === 0x89 && text(b, 1, 3) === "PNG") {
      out.type = "PNG"; out.w = (b[16] << 24 | b[17] << 16 | b[18] << 8 | b[19]) >>> 0; out.h = (b[20] << 24 | b[21] << 16 | b[22] << 8 | b[23]) >>> 0; let p = 8; while (p + 12 < b.length) { const n = (b[p] << 24 | b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3]) >>> 0, t = text(b, p + 4, 4), a = p + 8; if (t === "IDAT" || t === "IEND") break; if (t === "tEXt" || t === "iTXt") { const s = utf8(b, a, Math.min(n, 20000)); if (/^Software\0/.test(s) && !out.software) out.software = tidy(s.replace(/^Software\0+/, "")); else xmp(s, out); } if (t === "eXIf") tiff(b, a, n, out); p = a + n + 4; }
    } else if (text(b, 0, 4) === "RIFF" && text(b, 8, 4) === "WEBP") out.type = "WebP"; else if (text(b, 4, 4) === "ftyp") out.type = /avif/.test(text(b, 8, 24)) ? "AVIF" : /hei|mif1|msf1/.test(text(b, 8, 24)) ? "HEIC" : "MP4"; else if (text(b, 0, 3) === "GIF") out.type = "GIF";
    out.retouch = /meitu|美图|美圖|beautyplus|airbrush|facetune|faceapp|b612|faceu|轻颜|醒图|xingtu|retouch|ulike|bodytune|peachy|youcam|perfect365|picsart|snapseed|vsco|photogrid|capcut|剪映|lightroom|photoshop|gimp|pixelmator|affinity|express/i.test(out.software);
    return out;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = AF;
})(typeof globalThis !== "undefined" ? globalThis : this);
