"""
The small web pages the API serves (opt-in, live link): plain HTML, English and Arabic (RTL), no sign-in.
The language comes from ?lang=en|ar, else the browser's Accept-Language; nothing is stored in the browser.
"""
from html import escape

from fastapi import Request
from fastapi.responses import HTMLResponse

LANGS = ("en", "ar")

CSS = """
body{margin:0;background:#f5f4ef;color:#1f1e1d;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:30rem;margin:0 auto;padding:1.25rem}
.card{border-radius:1rem;padding:1.25rem;margin:1rem 0;background:#fff;border:1px solid #e3e1d8}
.card.leave{background:#fdecec;border-color:#e5484d}.card.careful{background:#fff6e0;border-color:#e5a000}.card.stay{background:#e8f6ec;border-color:#2e9e5b}
h1{font-size:1.4rem;margin:.2rem 0 .6rem}.muted{color:#6b6963;font-size:.9rem}
.badge{display:inline-block;border-radius:.5rem;padding:.1rem .5rem;font-size:.8rem;background:#1f1e1d;color:#fff}
a.btn,button{display:block;width:100%;box-sizing:border-box;text-align:center;border:0;border-radius:.8rem;padding:.9rem;margin:.6rem 0;
font:inherit;font-weight:600;background:#1f1e1d;color:#fff;text-decoration:none;cursor:pointer}
a.btn.call{background:#c62828}.lang{text-align:end;font-size:.9rem}
"""


def pick_lang(request: Request) -> str:
    asked = request.query_params.get("lang")
    if asked in LANGS:
        return asked
    header = request.headers.get("accept-language", "").lower()
    return "ar" if header.startswith("ar") else "en"


def page(request: Request, lang: str, title: str, body: str, status_code: int = 200, script: str = "") -> HTMLResponse:
    """`body` is trusted HTML built with escape(); `script` is inline JS for the page."""
    other = "en" if lang == "ar" else "ar"
    params = {k: v for k, v in request.query_params.items() if k != "lang"}
    query = "&".join([f"{escape(k)}={escape(v)}" for k, v in params.items()] + [f"lang={other}"])
    switch = f'<p class="lang"><a href="?{query}">{"English" if lang == "ar" else "العربية"}</a></p>'
    html = (
        f'<!doctype html><html lang="{lang}" dir="{"rtl" if lang == "ar" else "ltr"}"><head><meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width, initial-scale=1"><title>{escape(title)}</title>'
        f"<style>{CSS}</style></head><body><main>{switch}{body}</main>"
        f"{f'<script>{script}</script>' if script else ''}</body></html>"
    )
    return HTMLResponse(html, status_code=status_code, headers={"Cache-Control": "no-store"})
