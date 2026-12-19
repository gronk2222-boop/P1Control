"""Offline import of an approved P1 JSON export. Dry run is the default."""
import argparse
import json
from pathlib import Path

from psycopg.types.json import Jsonb

from crm_store import fields, fingerprint, index_unique, read_state, save_state
from database import connect


def run(bundle, commit):
    state, version = bundle["payload"], bundle["version"]
    if isinstance(state, str):
        state = json.loads(state)
    if type(version) is not int or version < 1:
        raise ValueError("Invalid export revision")
    orders, enquiries, links = fields(state)
    messages = index_unique(bundle.get("card_messages", []), "card messages")
    for item in messages.values():
        kind, _, key = item["conversation"].partition(":")
        if (kind == "inquiry" and key in enquiries) or (kind == "order" and key in orders):
            continue
        raise ValueError("Card message refers to an unknown deal")
    report = {
        "mode": "apply" if commit else "dry-run", "source_version": version,
        "orders": len(orders), "inquiries": len(enquiries), "clients": len(orders) + len(enquiries) - len(links),
        "linked_orders": len(links), "history": sum(len(i.get("history", [])) for i in enquiries.values()),
        "card_messages": len(messages),
    }
    if not commit:
        return report
    identity = fingerprint(bundle)
    with connect() as db:
        db.execute("SELECT pg_advisory_xact_lock(137010, 2)")
        prior = db.execute("SELECT fingerprint FROM crm_import WHERE source='p1'").fetchone()
        if prior:
            if prior["fingerprint"] != identity:
                raise ValueError("A different snapshot is already imported")
            return {**report, "status": "already-imported"}
        if db.execute("SELECT 1 FROM crm_workspace").fetchone():
            raise ValueError("Target CRM is not empty")
        save_state(db, state, version)
        for key, item in messages.items():
            deal_id = item["conversation"].split(":", 1)[1]
            db.execute("INSERT INTO crm_message VALUES (%s,%s,'card',0,%s)", (deal_id, key, Jsonb(item)))
        restored_version, restored = read_state(db)
        left = dict(state, inquiries=state.get("inquiries", []))
        if restored_version != version or restored != left:
            raise ValueError("Source and migrated CRM do not reconcile")
        db.execute("INSERT INTO crm_import(source,fingerprint,source_version) VALUES ('p1',%s,%s)", (identity, version))
    return {**report, "status": "imported"}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    print(json.dumps(run(json.loads(args.export.read_text()), args.apply), ensure_ascii=False))
