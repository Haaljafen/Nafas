"""
The live link a contact opens from an alert text (#24): GET /live/{token}, no sign-in, valid 24 hours.

It shows the device's current decision, the reason, when it was last updated, and either "hasn't responded yet"
(escalation), "SOS sent" (SOS) or "pressed I'm OK". The Emergency 999 button is a plain tel: link: the
contact taps it. Nothing on this page, or anywhere in Nafas, dials by itself.
"""
import json
from datetime import datetime
from html import escape

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import cache, texts
from api.app.db import Device, Event, LiveLink, get_session
from api.app.pages import page, pick_lang
from api.app.times import local_iso, utcnow

router = APIRouter(tags=["live"])

POLL_SECONDS = 5

T = {
    "en": {
        "title": "Nafas live status", "air_of": "Air near {name}", "updated": "Updated {time}",
        "no_data": "No recent reading yet.", "waiting": "{name} has not responded yet.",
        "ok": "{name} pressed “I’m OK” at {time}.", "sos": "{name} sent an SOS at {time}.",
        "call": "Emergency 999", "call_note": "Tap to call. Nafas never calls for you.",
        "gone_title": "This link has expired", "gone": "This link is no longer valid. Ask for a new one if you still need it.",
        "missing": "This link is not valid.",
    },
    "ar": {
        "title": "الحالة المباشرة في نَفَس", "air_of": "الهواء قرب {name}", "updated": "آخر تحديث {time}",
        "no_data": "لا توجد قراءة حديثة بعد.", "waiting": "{name} لم يردّ بعد.",
        "ok": "ضغط {name} على «أنا بخير» الساعة {time}.", "sos": "أرسل {name} نداء استغاثة الساعة {time}.",
        "call": "الطوارئ 999", "call_note": "اضغط للاتصال. نَفَس لا يتصل نيابةً عنك.",
        "gone_title": "انتهت صلاحية هذا الرابط", "gone": "لم يعد هذا الرابط صالحًا. اطلب رابطًا جديدًا إذا ما زلت بحاجة إليه.",
        "missing": "هذا الرابط غير صالح.",
    },
}


def find_link(session: Session, token: str) -> LiveLink:
    link = session.scalar(select(LiveLink).where(LiveLink.token == token))
    if not link:
        raise HTTPException(404, "not valid")
    if link.expires_at <= utcnow():
        raise HTTPException(410, "expired")
    return link


def live_state(session: Session, link: LiveLink) -> dict:
    """What the page shows. The device's current state comes from Redis; the event is the fallback."""
    device = session.get(Device, link.device_id)
    event = session.get(Event, link.event_id) if link.event_id else None
    try:
        current = json.loads(cache.get_live_state(device.id).get("state") or "null")
    except Exception:
        current = None
    if current:
        shown = {k: current.get(k) for k in ("decision", "type", "reason_code", "updated_at")}
    elif event:
        shown = {"decision": event.decision, "type": event.type, "reason_code": event.reason_code,
                 "updated_at": local_iso(event.ts, device.timezone)}
    else:
        shown = {"decision": None, "type": None, "reason_code": None, "updated_at": None}
    ok = bool(event and event.acknowledged_at)
    state = {
        "kind": link.kind, "device": {"name": device.name}, "simulated": bool(device.simulated), **shown,
        "ok": ok, "ok_at": local_iso(event.acknowledged_at, device.timezone) if ok else None,
        "sos_at": local_iso(link.created_at, device.timezone) if link.kind == "sos" else None,
        "expires_at": local_iso(link.expires_at, device.timezone),
    }
    state["version"] = f"{state['decision']}|{state['ok']}|{state['updated_at']}"
    return state


def hhmm(iso: str | None) -> str:
    return datetime.fromisoformat(iso).strftime("%H:%M") if iso else ""


def render(request: Request, lang: str, token: str, s: dict):
    t = T[lang]
    name = escape(s["device"]["name"])
    decision = s["decision"]
    words = texts.DECISION_AR if lang == "ar" else {d: d for d in ("Stay", "Careful", "Leave")}
    reasons = texts.REASON_AR if lang == "ar" else texts.REASON_EN
    if s["ok"]:
        status, tone = t["ok"].format(name=name, time=hhmm(s["ok_at"])), "stay"
    else:
        tone = (decision or "").lower() if decision else ""
        status = t["sos"].format(name=name, time=hhmm(s["sos_at"])) if s["kind"] == "sos" else t["waiting"].format(name=name)
    badge = f'<span class="badge">{texts.SIMULATED_AR if lang == "ar" else texts.SIMULATED_EN}</span> ' if s["simulated"] else ""
    if decision:
        headline = escape(words[decision])
        detail = escape(reasons.get(s["reason_code"] or "", ""))
        updated = escape(t["updated"].format(time=hhmm(s["updated_at"])))
    else:
        headline, detail, updated = "–", escape(t["no_data"]), ""
    body = (
        f'<div class="card {tone}" id="status">{badge}<p class="muted">{escape(t["air_of"].format(name=s["device"]["name"]))}</p>'
        f'<h1>{headline}</h1><p>{detail}</p><p class="muted">{updated}</p><p><strong>{status}</strong></p></div>'
        f'<a class="btn call" href="tel:999">{escape(t["call"])}</a><p class="muted">{escape(t["call_note"])}</p>'
    )
    script = (
        f"var v={json.dumps(s['version'])};setInterval(async function(){{try{{"
        f"var r=await fetch('/live/'+{json.dumps(token)}+'/state');if(!r.ok){{location.reload();return}}"
        f"var d=await r.json();if(d.version!==v)location.reload();}}catch(e){{}}}},{POLL_SECONDS * 1000});"
    )
    return page(request, lang, t["title"], body, script=script)


def problem(request: Request, status_code: int):
    lang = pick_lang(request)
    t = T[lang]
    title, message = (t["gone_title"], t["gone"]) if status_code == 410 else (t["title"], t["missing"])
    return page(request, lang, title, f'<div class="card"><h1>{escape(title)}</h1><p>{escape(message)}</p></div>', status_code=status_code)


@router.get("/live/{token}", response_class=HTMLResponse, include_in_schema=False)
def live_page(token: str, request: Request, session: Session = Depends(get_session)):
    try:
        link = find_link(session, token)
    except HTTPException as error:
        return problem(request, error.status_code)
    return render(request, pick_lang(request), token, live_state(session, link))


@router.get("/live/{token}/state", tags=["live"])
def live_json(token: str, session: Session = Depends(get_session)):
    """The page polls this; it is also what the contact sees, as data."""
    try:
        link = find_link(session, token)
    except HTTPException as error:
        return JSONResponse({"detail": error.detail}, status_code=error.status_code, headers={"Cache-Control": "no-store"})
    return JSONResponse(live_state(session, link), headers={"Cache-Control": "no-store"})
