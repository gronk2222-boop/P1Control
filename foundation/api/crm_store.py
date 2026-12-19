"""Relational CRM storage with a compatibility projection for P1Control."""
import hashlib
import json

from fastapi import HTTPException
from psycopg.types.json import Jsonb


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def index_unique(items, label):
    if not isinstance(items, list):
        raise ValueError(f"{label} must be a list")
    result = {}
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not item["id"]:
            raise ValueError(f"Missing identifier in {label}")
        if item["id"] in result:
            raise ValueError(f"Duplicate identifier in {label}")
        result[item["id"]] = item
    return result


def fields(state):
    if not isinstance(state, dict):
        raise ValueError("Snapshot must be an object")
    orders = index_unique(state.get("orders"), "orders")
    inquiries = index_unique(state.get("inquiries", []), "inquiries")
    if orders.keys() & inquiries.keys():
        raise ValueError("Order and inquiry identifiers overlap")
    links = {}
    for key, inquiry in inquiries.items():
        linked = inquiry.get("orderId")
        if linked:
            if linked not in orders or linked in links:
                raise ValueError("Invalid or ambiguous inquiry-to-order link")
            links[linked] = key
        index_unique(inquiry.get("history", []), "inquiry history")
    for deal in (*orders.values(), *inquiries.values()):
        if not isinstance(deal.get("client"), str) or not deal["client"].strip():
            raise ValueError("A deal has no client name")
        if type(deal.get("revision")) is not int or deal["revision"] < 0:
            raise ValueError("Invalid deal revision")
    return orders, inquiries, links


def read_state(db, lock=False):
    selector = "SELECT version, attributes FROM crm_workspace WHERE id = 'p1'"
    row = db.execute(selector + (" FOR UPDATE" if lock else " FOR SHARE")).fetchone()
    if not row:
        raise HTTPException(503, "CRM snapshot must be imported first")
    state = row["attributes"]
    state.update(orders=[], inquiries=[])
    for deal in db.execute("""
        SELECT d.*, c.name, c.phone, c.email FROM crm_deal d JOIN crm_client c ON c.id=d.client_id
        ORDER BY kind, position
    """):
        value = deal["attributes"]
        value.update(id=deal["id"], revision=deal["revision"], client=value.pop("_client_name", deal["name"]))
        if deal["kind"] == "inquiry":
            value["history"] = []
            if deal["linked_order_id"]:
                value["orderId"] = deal["linked_order_id"]
            state["inquiries"].append(value)
        else:
            state["orders"].append(value)
    by_id = {i["id"]: i for i in state["inquiries"]}
    for message in db.execute("SELECT deal_id, attributes FROM crm_message WHERE origin='history' ORDER BY deal_id, position"):
        by_id[message["deal_id"]]["history"].append(message["attributes"])
    return row["version"], state


def save_state(db, state, version):
    orders, inquiries, links = fields(state)
    for kind, deals in (("inquiry", inquiries), ("order", orders)):
        for position, (key, deal) in enumerate(deals.items()):
            client_id = "inquiry:" + links[key] if key in links else kind + ":" + key
            if key not in links:
                db.execute("""
                    INSERT INTO crm_client VALUES (%s,%s,%s,%s)
                    ON CONFLICT (id) DO UPDATE SET name=excluded.name,phone=excluded.phone,email=excluded.email
                """, (client_id, deal["client"], deal.get("phone") or "", deal.get("email") or ""))
            attrs = {k: v for k, v in deal.items() if k not in ("id", "client", "revision", "history", "orderId")}
            if key in links:
                attrs["_client_name"] = deal["client"]
            db.execute("""
                INSERT INTO crm_deal VALUES (%s,%s,%s,%s,%s,%s,%s)
                ON CONFLICT (id) DO UPDATE SET client_id=excluded.client_id, linked_order_id=excluded.linked_order_id,
                    position=excluded.position,revision=excluded.revision,attributes=excluded.attributes
            """, (key, kind, client_id, deal.get("orderId"), position, deal["revision"], Jsonb(attrs)))
            if kind == "inquiry":
                history = deal.get("history", [])
                db.execute("DELETE FROM crm_message WHERE deal_id=%s AND origin='history' AND NOT (id=ANY(%s))",
                           (key, [item["id"] for item in history]))
                for position, item in enumerate(history):
                    db.execute("""
                        INSERT INTO crm_message VALUES (%s,%s,'history',%s,%s)
                        ON CONFLICT (deal_id,origin,id) DO UPDATE SET
                            position=excluded.position,attributes=excluded.attributes
                    """, (key, item["id"], position, Jsonb(item)))
    # CRM cards are never silently removed by a compatibility snapshot.
    existing = db.execute("SELECT id FROM crm_deal WHERE NOT (id=ANY(%s)) LIMIT 1",
                          ([*orders, *inquiries],)).fetchone()
    if existing:
        raise HTTPException(409, "Snapshot omits a stored CRM card")
    remainder = {k: v for k, v in state.items() if k not in ("orders", "inquiries")}
    db.execute("""
        INSERT INTO crm_workspace VALUES ('p1',%s,%s)
        ON CONFLICT (id) DO UPDATE SET version=excluded.version,attributes=excluded.attributes
    """, (version, Jsonb(remainder)))
