"""
Emergency contacts and their opt-in (#23).

A contact starts `pending`. They get one text with a link; only when they open it and agree is `opted_in` set
(the app shows `confirmed`). The same link lets them stop alerts again (opt-out) or decline. Alerts (escalation,
SOS) go to opted-in contacts only, looked up when the alert is sent: see api/app/escalation.py.
"""
import json
import logging
import re
import secrets
from datetime import datetime, timezone
from html import escape
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import alerts
from api.app.auth import current_user
from api.app.db import Contact, User, get_session
from api.app.pages import page, pick_lang
from api.app.settings import get_settings

log = logging.getLogger("nafas.contacts")

router = APIRouter(tags=["contacts"])

E164 = re.compile(r"^\+[1-9]\d{7,14}$")
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
Relation = Literal["mum", "dad", "sibling", "partner", "friend", "teacher", "doctor", "other"]


def public_id(contact_id: int) -> str:
    return f"ct-{contact_id}"


def parse_id(value: str) -> int:
    match = re.fullmatch(r"ct-(\d+)", value)
    if not match:
        raise HTTPException(404, "no such contact")
    return int(match.group(1))


def status_of(c: Contact) -> str:
    """confirmed: agreed. opted_out: stopped alerts or said no thanks. pending: no answer yet."""
    return "confirmed" if c.opted_in else "opted_out" if c.opted_out_at is not None else "pending"


def contact_json(c: Contact) -> dict:
    """contact.json / one entry of contacts.json."""
    return {
        "id": public_id(c.id), "name": c.name, "relation": c.relation, "relation_label": c.relation_label,
        "phone": c.phone, "email": c.email, "status": status_of(c),
    }


class ContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    relation: Relation | None = None
    relation_label: str | None = Field(default=None, max_length=30)
    phone: str
    email: str | None = Field(default=None, max_length=255)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name is required")
        return v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        v = v.strip()
        if not E164.match(v):
            raise ValueError("phone must be a full international number, like +97330000004")
        if alerts.is_emergency_number(v):
            raise ValueError("an emergency number cannot be an emergency contact")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str | None) -> str | None:
        v = (v or "").strip() or None
        if v and not EMAIL.match(v):
            raise ValueError("email is not valid")
        return v

    @field_validator("relation_label")
    @classmethod
    def _label(cls, v: str | None) -> str | None:
        return (v or "").strip() or None


def optin_link(token: str) -> str:
    return f"{get_settings().api_base_url.rstrip('/')}/contacts/optin?token={token}"


def optin_message(token: str) -> str:
    """The confirmation text, English then Arabic (we do not know the contact's language)."""
    link = optin_link(token)
    return (
        "Nafas: someone added you as an emergency contact for their asthma air alerts. You get a message only if "
        f"their air is unsafe and they do not answer. To agree: {link}\n"
        "نَفَس: أضافك شخص كجهة اتصال للطوارئ لتنبيهات جودة الهواء الخاصة بالربو. ستصلك رسالة فقط إذا كان "
        f"هواؤه غير آمن ولم يردّ. للموافقة: {link}"
    )


def send_optin(contact: Contact) -> bool:
    """Texts the opt-in link to a pending contact. False when the text could not be sent."""
    try:
        alerts.send_alert("sms", contact.phone, optin_message(contact.optin_token))
        return True
    except alerts.AlertError:
        log.exception("contact %s: the confirmation text could not be sent", contact.id)
        return False


def owned_contact(session: Session, user: User, contact_id: str) -> Contact:
    contact = session.get(Contact, parse_id(contact_id))
    if not contact or contact.user_id != user.id:
        raise HTTPException(404, "no such contact")
    return contact


def opted_in_contacts(session: Session, user_id: int) -> list[Contact]:
    """The only people Nafas alerts."""
    return list(session.scalars(select(Contact).where(Contact.user_id == user_id, Contact.opted_in.is_(True)).order_by(Contact.id)))


@router.get("/contacts")
def list_contacts(user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    rows = session.scalars(select(Contact).where(Contact.user_id == user.id).order_by(Contact.id))
    return {"contacts": [contact_json(c) for c in rows]}


@router.post("/contacts", status_code=201)
def add_contact(body: ContactIn, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    if session.scalar(select(Contact.id).where(Contact.user_id == user.id, Contact.phone == body.phone)):
        raise HTTPException(409, "this number is already one of your contacts")
    contact = Contact(
        user_id=user.id, name=body.name, relation=body.relation,
        relation_label=body.relation_label if body.relation == "other" else None,
        phone=body.phone, email=body.email, opted_in=False, optin_token=secrets.token_urlsafe(24),
    )
    session.add(contact)
    session.commit()
    send_optin(contact)  # a failed text leaves the contact pending; the user can Resend
    return contact_json(contact)


@router.post("/contacts/{contact_id}/resend")
def resend(contact_id: str, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    contact = owned_contact(session, user, contact_id)
    if contact.opted_in:
        return contact_json(contact)  # already agreed: nothing to send
    if contact.opted_out_at is not None:
        raise HTTPException(409, "this contact asked not to get alerts; they can turn them back on from their link")
    contact.optin_token = secrets.token_urlsafe(24)  # the earlier link stops working
    session.commit()
    if not send_optin(contact):
        raise HTTPException(502, "the text could not be sent; try again")
    return contact_json(contact)


class OptinIn(BaseModel):
    token: str = Field(min_length=8, max_length=64)


def contact_by_token(session: Session, token: str) -> Contact | None:
    return session.scalar(select(Contact).where(Contact.optin_token == token))


@router.post("/contacts/optin")
def optin(body: OptinIn, session: Session = Depends(get_session)) -> dict:
    """The contact agrees (or agrees again after stopping). No sign-in: the secret link is the proof. Repeating it changes nothing."""
    contact = contact_by_token(session, body.token)
    if not contact:
        raise HTTPException(404, "this link is not valid any more")
    if not contact.opted_in:
        contact.opted_in = True
        contact.optin_ts = datetime.now(timezone.utc).replace(tzinfo=None)
        contact.opted_out_at = None
        session.commit()
    return {"status": "confirmed"}


@router.post("/contacts/optout")
def optout(body: OptinIn, session: Session = Depends(get_session)) -> dict:
    """The contact stops alerts, or says no thanks to the invitation. Effective at once, also for a countdown already
    running (contacts are looked up when the alert is sent). Repeating it changes nothing."""
    contact = contact_by_token(session, body.token)
    if not contact:
        raise HTTPException(404, "this link is not valid any more")
    if contact.opted_out_at is None:
        contact.opted_out_at = datetime.now(timezone.utc).replace(tzinfo=None)
    if contact.opted_in:
        contact.opted_in = False
    session.commit()
    return {"status": "stopped"}


T = {
    "en": {
        "title": "Nafas emergency contact", "ask": "Be an emergency contact?",
        "body": "Someone added you to get a message if the air around them becomes unsafe and they do not answer. "
                "You will not get anything else. Nafas never calls emergency services by itself.",
        "agree": "Yes, I agree", "decline": "No thanks", "done": "Thank you. You are confirmed.",
        "stop": "Stop alerts", "stopped": "Alerts are stopped. You will not get any more messages from Nafas for this person.",
        "again": "Turn alerts back on", "bad": "This link is not valid any more.", "fail": "Something went wrong. Please try again.",
    },
    "ar": {
        "title": "جهة اتصال للطوارئ في نَفَس", "ask": "هل تقبل أن تكون جهة اتصال للطوارئ؟",
        "body": "أضافك شخص لتصلك رسالة إذا أصبح الهواء حوله غير آمن ولم يردّ. لن تصلك أي رسائل أخرى. "
                "نَفَس لا يتصل بالطوارئ من تلقاء نفسه.",
        "agree": "نعم، أوافق", "decline": "لا، شكرًا", "done": "شكرًا لك. تم تأكيدك.",
        "stop": "أوقف التنبيهات", "stopped": "تم إيقاف التنبيهات. لن تصلك أي رسائل أخرى من نَفَس بخصوص هذا الشخص.",
        "again": "أعد تشغيل التنبيهات", "bad": "هذا الرابط لم يعد صالحًا.", "fail": "حدث خطأ. حاول مرة أخرى.",
    },
}


@router.get("/contacts/optin", response_class=HTMLResponse, include_in_schema=False)
def optin_page(request: Request, token: str = "", session: Session = Depends(get_session)):
    """The page behind the link in the text. Opening it changes nothing; the buttons post the choice."""
    lang = pick_lang(request)
    t = T[lang]
    contact = contact_by_token(session, token) if token else None
    if not contact:
        return page(request, lang, t["title"], f'<div class="card"><h1>{escape(t["bad"])}</h1></div>', status_code=404)

    def button(action: str, label: str) -> str:
        return f'<button data-action="{action}">{escape(label)}</button>'

    if contact.opted_in:
        card = f'<div class="card stay"><h1>{escape(t["done"])}</h1>{button("optout", t["stop"])}'
    elif contact.opted_out_at is not None:
        card = f'<div class="card"><h1>{escape(t["stopped"])}</h1>{button("optin", t["again"])}'
    else:
        card = f'<div class="card"><h1>{escape(t["ask"])}</h1><p>{escape(t["body"])}</p>{button("optin", t["agree"])}{button("optout", t["decline"])}'
    body = card + '<p id="msg" class="muted"></p></div>'
    script = (
        "document.querySelectorAll('button[data-action]').forEach(function(b){b.onclick=async function(){b.disabled=true;"
        "try{var r=await fetch('/contacts/'+b.dataset.action,{method:'POST',headers:{'Content-Type':'application/json'},"
        f"body:JSON.stringify({{token:{json.dumps(token)}}})}});if(!r.ok)throw 0;location.reload();}}"
        f"catch(e){{b.disabled=false;document.getElementById('msg').textContent={json.dumps(t['fail'])};}}}};}});"
    )
    return page(request, lang, t["title"], body, script=script)
