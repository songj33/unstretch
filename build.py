"""Assemble src/ into a single self-contained index.html (no dependencies)."""
import base64, os
d = os.path.dirname(os.path.abspath(__file__))
r = lambda n: open(os.path.join(d, "src", n), encoding="utf-8").read()
engine = "\n".join(r(n) for n in ("core.js", "trace.js", "bend.js", "film.js", "shake.js", "lines.js", "repeat.js", "shape.js", "file.js", "detect.js"))
app = r("app.js")
# the digits of the ruler: Sofia Sans Condensed cut down to numbers (SIL Open Font License, src/font/OFL.txt)
face = "\n".join("@font-face{font-family:Digits;font-weight:%s;src:url(data:font/woff2;base64,%s) format('woff2')}" % (w, base64.b64encode(open(os.path.join(d, "src", "font", f), "rb").read()).decode())
                 for w, f in (("400 600", "digits-500.woff2"), ("700 900", "digits-800.woff2")))
for name, text in (("engine", engine), ("worker.js", r("worker.js")), ("app.js", app)):
    assert "</script" not in text.lower(), name + " would end the script tag early"
html = (r("template.html")
        .replace("/*__STYLE__*/", face + "\n" + r("style.css"))
        .replace("/*__ENGINE__*/", engine)
        .replace("/*__WORKER__*/", r("worker.js"))
        .replace("/*__APP__*/", app))
open(os.path.join(d, "index.html"), "w", encoding="utf-8").write(html)
print("built index.html,", len(html.encode("utf-8")), "bytes")
