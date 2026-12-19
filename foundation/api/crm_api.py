import hmac
import os
import re
from datetime import datetime, timezone
from email import policy
from email.parser import BytesParser
from email.utils import parseaddr
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Request
from psycopg.types.json import Jsonb
from pydantic import BaseModel, ConfigDict, StringConstraints

from crm_store import fingerprint, read_state, save_state
from database import connect

router = APIRouter(prefix="/crm")
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
Identifier = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=250)]


def authorize(config, supplied):
    secret = os.environ.get(config, "")
    if not secret or not hmac.compare_digest(secret.encode(), (supplied or "").encode()):
        raise HTTPException(403, "Invalid CRM credential")


def trusted(authorization: Annotated[str | None, Header()] = None):
    authorize("P1_CRM_STORE_TOKEN", authorization.removeprefix("Bearer ") if (authorization or "").startswith("Bearer ") else "")


class Snapshot(BaseModel):
    version: int
    payload: dict


class Note(BaseModel):
    id: UUID
    actor: Identifier
    sender: Identifier
    text: Text
    revision: int


class Incoming(BaseModel):
    model_config = ConfigDict(extra="forbid")
    thread_id: Identifier
    message_id: Identifier
    client: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    text: Text


@router.get("/snapshot", dependencies=[Depends(trusted)])
def snapshot():
    with connect() as db:
        version, state = read_state(db)
    return {"version": version, "payload": state}


@router.put("/snapshot", dependencies=[Depends(trusted)])
def update_snapshot(value: Snapshot):
    with connect() as db:
        version, _ = read_state(db, lock=True)
        if value.version != version:
            raise HTTPException(409, "CRM snapshot already changed")
        try:
            save_state(db, value.payload, version + 1)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    return {"version": version + 1}


def deal_of(db, kind, deal_id, lock=False):
    row = db.execute("SELECT id,kind,revision FROM crm_deal WHERE kind=%s AND id=%s" +
                     (" FOR SHARE" if lock else ""), (kind, deal_id)).fetchone()
    if not row:
        raise HTTPException(404, "CRM card not found")
    return row


@router.get("/cards/{kind}/{deal_id}/messages", dependencies=[Depends(trusted)])
def messages(kind: Literal["order", "inquiry"], deal_id: str, revision: int):
    with connect() as db:
        if deal_of(db, kind, deal_id, lock=True)["revision"] != revision:
            raise HTTPException(409, "CRM card changed")
        return [r["attributes"] for r in db.execute("""
            SELECT attributes FROM crm_message WHERE deal_id=%s AND origin='card'
            ORDER BY (attributes->>'at')::bigint DESC, id LIMIT 200
        """, (deal_id,))]


@router.post("/cards/{kind}/{deal_id}/notes", dependencies=[Depends(trusted)])
def note(kind: Literal["order", "inquiry"], deal_id: str, data: Note):
    with connect() as db:
        deal = deal_of(db, kind, deal_id, lock=True)
        if data.revision != deal["revision"]:
            raise HTTPException(409, "CRM card changed")
        key = str(data.id)
        message = {"id": key, "conversation": f"{kind}:{deal_id}", "channel": "note", "actor": data.actor,
                   "sender": data.sender, "body": data.text, "target": "", "status": "saved",
                   "at": int(datetime.now(timezone.utc).timestamp() * 1000)}
        db.execute("INSERT INTO crm_message VALUES (%s,%s,'card',0,%s) ON CONFLICT DO NOTHING",
                   (deal_id, key, Jsonb(message)))
        saved = db.execute("SELECT attributes FROM crm_message WHERE origin='card' AND id=%s", (key,)).fetchone()
        if not saved or any(saved["attributes"].get(field) != message[field]
                            for field in ("conversation", "channel", "actor", "body")):
            raise HTTPException(409, "Message ID is already in use")
    return {"status": "saved"}


def ingest(channel, source, value):
    thread = source + ":" + value.thread_id
    signature = fingerprint(value.model_dump())
    timestamp = datetime.now(timezone.utc).isoformat()
    with connect() as db:
        version, state = read_state(db, lock=True)
        prior = db.execute("""
            SELECT d.fingerprint, d.message_id, t.deal_id FROM crm_delivery d JOIN crm_channel_thread t
            USING(channel,external_thread) WHERE channel=%s AND external_thread=%s AND external_id=%s
        """, (channel, thread, value.message_id)).fetchone()
        if prior:
            if prior["fingerprint"] != signature:
                raise HTTPException(409, "Delivery ID was reused with different content")
            return {"id": prior["deal_id"], "message_id": prior["message_id"], "duplicate": True}
        row = db.execute("SELECT deal_id FROM crm_channel_thread WHERE channel=%s AND external_thread=%s",
                         (channel, thread)).fetchone()
        if row:
            deal = next((i for i in state["inquiries"] if i["id"] == row["deal_id"]), None)
            if deal is None:
                raise HTTPException(503, "Delivery thread is inconsistent")
        else:
            if len(state["inquiries"]) >= 2000:
                raise HTTPException(409, "CRM inquiry limit reached")
            deal = {
                "id": str(uuid4()), "client": value.client, "phone": "", "source": channel,
                "subject": value.text[:500], "status": "Новое", "callback": "", "managerId": "",
                "createdBy": "crm-channel", "createdAt": timestamp, "updatedAt": timestamp,
                "revision": 0, "creationKey": fingerprint([channel, thread]), "history": [],
            }
            state["inquiries"].insert(0, deal)
        if len(deal["history"]) >= 200:
            raise HTTPException(409, "CRM inquiry history limit reached")
        message_id = str(uuid4())
        event = {"id": message_id, "actorId": "crm-channel", "actorName": value.client,
                 "at": timestamp, "text": value.text, "social": {"hash": signature, "names": []}}
        if channel == "Почта":
            event["mail"] = {"from": value.client, "mid": value.message_id, "topic": deal["subject"],
                             "hash": signature, "names": []}
        deal["history"].append(event)
        deal.update(updatedAt=timestamp, revision=deal["revision"] + 1)
        save_state(db, state, version + 1)
        if not row:
            db.execute("INSERT INTO crm_channel_thread VALUES (%s,%s,%s)", (channel, thread, deal["id"]))
        db.execute("INSERT INTO crm_delivery VALUES (%s,%s,%s,%s,%s)",
                   (channel, thread, value.message_id, signature, message_id))
    return {"id": deal["id"], "message_id": message_id, "duplicate": False}


@router.post("/ingress/telegram")
def telegram(update: Annotated[dict, Body()],
             secret: Annotated[str | None, Header(alias="X-Telegram-Bot-Api-Secret-Token")] = None):
    authorize("P1_CRM_TELEGRAM_SECRET", secret)
    message = update.get("message")
    if not isinstance(message, dict):
        return {"ignored": True}
    chat, author = message.get("chat"), message.get("from")
    if (not isinstance(chat, dict) or chat.get("type") != "private" or not isinstance(author, dict)
            or author.get("is_bot") is not False):
        return {"ignored": True}
    if type(chat.get("id")) is not int or type(message.get("message_id")) is not int or chat["id"] < 1:
        raise HTTPException(422, "Invalid Telegram identifiers")
    text = message.get("text") or message.get("caption")
    if not isinstance(text, str) or not text.strip() or text.startswith("/"):
        return {"ignored": True}
    name = " ".join(chat[k] for k in ("first_name", "last_name") if isinstance(chat.get(k), str))
    return ingest("Telegram", "telegram", Incoming(thread_id=str(chat["id"]),
                  message_id=str(message["message_id"]), client=(name.strip() or "Telegram")[:160], text=text[:4000]))


@router.post("/ingress/avito")
def avito(value: Incoming, authorization: Annotated[str | None, Header()] = None):
    # This boundary accepts normalized events from the configured Avito gateway.
    authorize("P1_CRM_AVITO_GATEWAY_TOKEN", authorization.removeprefix("Bearer ") if (authorization or "").startswith("Bearer ") else "")
    return ingest("Авито", "gateway", value)


@router.post("/ingress/mail")
async def mail(request: Request, authorization: Annotated[str | None, Header()] = None):
    authorize("P1_CRM_MAIL_GATEWAY_TOKEN", authorization.removeprefix("Bearer ") if (authorization or "").startswith("Bearer ") else "")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > 1024 * 1024:
            raise HTTPException(413, "Mail message is too large")
        raw.extend(chunk)
    message = BytesParser(policy=policy.default).parsebytes(bytes(raw))
    address = parseaddr(message.get("From", ""))[1].lower()
    mid = message.get("Message-ID", "").strip()
    body = message.get_body(preferencelist=("plain",))
    if not address or len(address) > 160 or not re.fullmatch(r"<[^<>\s]{1,240}>", mid) or body is None:
        raise HTTPException(422, "Mail requires From, Message-ID and a text/plain body")
    references = re.findall(r"<[^<>\s]{1,240}>", message.get("References", "") or message.get("In-Reply-To", ""))
    thread = fingerprint([address, references[0] if references else mid])
    text = body.get_content().strip()
    if not text:
        raise HTTPException(422, "Mail body is empty")
    from starlette.concurrency import run_in_threadpool
    return await run_in_threadpool(ingest, "Почта", "mail", Incoming(
        thread_id=thread, message_id=mid, client=address, text=text[:4000]))
