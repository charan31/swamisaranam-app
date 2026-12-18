"""Turns the SwamiSaranam prototype page into src/html.ts, the screen the app shows.

Usage: python3 scripts/build-html.py path/to/swamisaranam.html
"""
import json, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from inject_api import inject
# The API layer is always included. It stays switched off until the app is given a server address.
src = inject(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
head = ('<!doctype html><html lang="te"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<style>:root{color-scheme:dark}html,body{margin:0;background:#000;-webkit-text-size-adjust:100%}'
        '[hidden]{display:none!important}img{max-width:100%}body{-webkit-tap-highlight-color:transparent}</style>')
doc = head + src + "</body></html>"
i = doc.index("</style>", doc.index("<style>", doc.index("<title>"))) + len("</style>")
doc = doc[:i] + "</head><body>" + doc[i:]
out = pathlib.Path(__file__).resolve().parent.parent / "src" / "html.ts"
out.write_text("// Generated from the SwamiSaranam prototype. Do not edit by hand.\n"
               "export const APP_HTML = " + json.dumps(doc, ensure_ascii=False) + ";\n", encoding="utf-8")
print("wrote", out, len(doc), "characters")
