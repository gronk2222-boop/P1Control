import json
import os
from pathlib import Path
from decimal import Decimal
from typing import Annotated
from uuid import UUID, uuid4

import httpx
import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from psycopg.types.json import Jsonb

from database import connect
from crm_api import router as crm_router
from erpnext import ERPNext

app = FastAPI(title="P1 Foundation")
app.include_router(crm_router)
WRITERS = {"director", "manager"}
SESSION_COOKIES = {"__Host-p1_app", "__Host-p1_work", "p1_app_local", "p1_work_local"}


class RecordInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]


def identity(request: Request):
    url = os.environ["P1_CRM_URL"].rstrip("/")
    headers = {}
    if authorization := request.headers.get("authorization"):
        headers["Authorization"] = authorization
    cookies = {} if headers else {k: v for k, v in request.cookies.items() if k in SESSION_COOKIES}
    if cookies:
        if request.method != "GET" and request.headers.get("origin") != url:
            raise HTTPException(403, "Invalid session origin")
    if not headers and not cookies:
        raise HTTPException(401, "P1Control session required")
    try:
        response = httpx.get(url + "/api/work/foundation-session", headers=headers,
                             cookies=cookies, timeout=5, trust_env=False)
    except httpx.RequestError as exc:
        raise HTTPException(503, "P1Control session service unavailable") from exc
    if response.status_code in (401, 403):
        raise HTTPException(response.status_code, "P1Control session rejected")
    try:
        response.raise_for_status()
        actor = response.json()
        if not isinstance(actor.get("id"), str) or not isinstance(actor.get("role"), str):
            raise ValueError
        return actor
    except (httpx.HTTPError, ValueError, AttributeError) as exc:
        raise HTTPException(503, "Invalid P1Control session response") from exc


Actor = Annotated[dict, Depends(identity)]


def require_role(actor, roles, operation, target):
    if actor["role"] not in roles:
        with connect() as db:
            audit(db, actor, operation + ".denied", target)
        raise HTTPException(403, "Insufficient P1 role")


def audit(db, actor, operation, target):
    db.execute("INSERT INTO action_log (actor, operation, target) VALUES (%s, %s, %s)",
               (actor["id"], operation, str(target)))


@app.exception_handler(psycopg.OperationalError)
def database_unavailable(_request, _exc):
    return JSONResponse(status_code=503, content={"detail": "P1 database unavailable"})


@app.get("/health")
def health():
    with connect() as db:
        db.execute("SELECT 1 FROM pilot_record LIMIT 1")
    return {"status": "ok"}


@app.post("/records", status_code=201)
def create_record(record: RecordInput, actor: Actor):
    record_id = uuid4()
    require_role(actor, WRITERS, "record.create", record_id)
    with connect() as db:
        row = db.execute("INSERT INTO pilot_record (id, label, actor) VALUES (%s, %s, %s) RETURNING *",
                         (record_id, record.label, actor["id"])).fetchone()
        audit(db, actor, "record.create", record_id)
    return row


@app.get("/records/{record_id}")
def get_record(record_id: UUID, actor: Actor):
    with connect() as db:
        row = db.execute("SELECT * FROM pilot_record WHERE id = %s AND (actor = %s OR %s)",
                         (record_id, actor["id"], actor["role"] == "director")).fetchone()
        if row is None:
            raise HTTPException(404, "Record not found")
        audit(db, actor, "record.read", record_id)
    return row


@app.post("/erp/items")
def create_erp_item(record: RecordInput, actor: Actor,
                    key: Annotated[UUID, Header(alias="Idempotency-Key")]):
    require_role(actor, {"director"}, "erp.item.create", key)
    item_code = "P1-PILOT-" + key.hex
    # Reserve the key before contacting ERPNext. The reservation survives a
    # timeout, so a replay cannot change the actor or payload after a remote write.
    with connect() as db:
        db.execute(
            "INSERT INTO erp_item_request (id, actor, label, item_code) VALUES (%s, %s, %s, %s) "
            "ON CONFLICT (id) DO NOTHING", (key, actor["id"], record.label, item_code),
        )
    with connect() as db:
        prior = db.execute("SELECT * FROM erp_item_request WHERE id = %s FOR UPDATE", (key,)).fetchone()
        if prior["actor"] != actor["id"] or prior["label"] != record.label:
            raise HTTPException(409, "Idempotency key already used")
        if not prior["completed"]:
            ERPNext().create_pilot_item(item_code, record.label)
            db.execute("UPDATE erp_item_request SET completed = true WHERE id = %s", (key,))
            audit(db, actor, "erp.item.create", item_code)
    return {"item_code": item_code}


# A director approves a manually supplied material list; no calculator or
# external ERP write is involved in this approval operation.
class ProcurementLine(BaseModel):
    model_config = ConfigDict(extra="forbid")
    item_code: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=140)]
    quantity: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=4)]


class ProcurementSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")
    deal_revision: Annotated[int, Field(ge=0)]
    items: Annotated[list[ProcurementLine], Field(min_length=1, max_length=100)]


@app.post("/procurement/orders/{deal_id}/specifications")
def approve_procurement_spec(deal_id: str, data: ProcurementSpec, actor: Actor,
                             key: Annotated[UUID, Header(alias="Idempotency-Key")]):
    require_role(actor, {"director"}, "procurement.spec.approve", deal_id)
    codes = [item.item_code for item in data.items]
    if len(set(codes)) != len(codes):
        raise HTTPException(422, "Material codes must be unique")
    items = [{"item_code": item.item_code, "quantity": format(item.quantity.normalize(), "f")}
             for item in sorted(data.items, key=lambda line: line.item_code)]
    with connect() as db:
        deal = db.execute("SELECT kind, revision FROM crm_deal WHERE id=%s FOR SHARE", (deal_id,)).fetchone()
        if not deal or deal["kind"] != "order":
            raise HTTPException(404, "CRM order not found")
        previous = db.execute("SELECT * FROM procurement_specification WHERE id=%s", (key,)).fetchone()
        if previous is None:
            if deal["revision"] != data.deal_revision:
                raise HTTPException(409, "CRM order changed")
            inserted = db.execute(
                "INSERT INTO procurement_specification (id,deal_id,deal_revision,approved_by,items) "
                "VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING *",
                (key, deal_id, data.deal_revision, actor["id"], Jsonb(items))).fetchone()
            if inserted:
                audit(db, actor, "procurement.spec.approve", key)
                return inserted
            previous = db.execute("SELECT * FROM procurement_specification WHERE id=%s", (key,)).fetchone()
        if not previous or (previous["deal_id"], previous["deal_revision"], previous["approved_by"],
                            previous["items"]) != (deal_id, data.deal_revision, actor["id"], items):
            raise HTTPException(409, "Approval already exists or idempotency key was reused")
        return previous


@app.get("/procurement/orders/{deal_id}/specifications/{spec_id}")
def get_procurement_spec(deal_id: str, spec_id: UUID, actor: Actor):
    require_role(actor, {"director"}, "procurement.spec.read", deal_id)
    with connect() as db:
        row = db.execute("SELECT * FROM procurement_specification WHERE deal_id=%s AND id=%s",
                         (deal_id, spec_id)).fetchone()
        if row is None:
            raise HTTPException(404, "Approved specification not found")
        return row


@app.get("/procurement/pilot/latest")
def procurement_pilot_latest(actor: Actor):
    require_role(actor, {"director"}, "procurement.pilot.read", "latest")
    evidence_file = os.environ.get("P1_PROCUREMENT_EVIDENCE_FILE")
    if not evidence_file:
        raise HTTPException(503, "Procurement pilot is disabled")
    try:
        evidence = json.loads(Path(evidence_file).read_text())
        key = UUID(evidence["specification_id"])
        deal = evidence["crm_order_id"]
        result = evidence["erpnext"]
    except (OSError, ValueError, TypeError, KeyError) as exc:
        raise HTTPException(404, "Verified procurement demo is not available") from exc
    if result.get("deal_ref") != f"P1-PROC-PILOT-{key.hex}:{deal}":
        raise HTTPException(409, "ERPNext result does not match the CRM order")
    with connect() as db:
        row = db.execute("SELECT id, deal_id, items FROM procurement_specification WHERE id=%s AND deal_id=%s",
                         (key, deal)).fetchone()
        if not row:
            raise HTTPException(404, "Approved specification not found")
    return {"mode": "synthetic-pilot", "specification": row, "erpnext": result}
