"""Live PostgreSQL and browser acceptance for the isolated CRM pilot."""
import json
import os
import smtplib
import socket
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from email.message import EmailMessage
from urllib.parse import urlsplit

import httpx
import psycopg
from aiosmtpd.controller import Controller
from playwright.sync_api import expect, sync_playwright

crm = os.environ["P1_CRM_URL"]
api = os.environ["P1_API_URL"]
accounts = json.load(open(sys.argv[1]))
evidence_file = sys.argv[2]
telegram_secret = os.environ["P1_CRM_TELEGRAM_SECRET"]
telegram_headers = {"X-Telegram-Bot-Api-Secret-Token": telegram_secret}


def require(response, status=200):
    assert response.status_code == status, (response.request.method, response.request.url.path,
                                               response.status_code, response.text[:350])
    return response.json()


@contextmanager
def signed_in(role):
    with httpx.Client(timeout=20, trust_env=False, headers={"Origin": crm}) as client:
        require(client.post(crm + "/api/work/password-auth", json=accounts[role]))
        yield client


def verify_chat(client, card, snippets, kind="inquiry"):
    result = require(client.get(crm + "/api/work/client-conversation/" + kind + "/" + card))
    for text in snippets:
        assert sum(item["text"] == text for item in result["messages"]) == 1, result
    return result


class IncomingMail:
    delivered = None

    async def handle_DATA(self, _server, _session, envelope):
        headers = {"Authorization": "Bearer " + os.environ["P1_CRM_MAIL_GATEWAY_TOKEN"],
                   "Content-Type": "message/rfc822"}
        async with httpx.AsyncClient(trust_env=False) as client:
            response = await client.post(api + "/crm/ingress/mail", headers=headers, content=envelope.content)
        if response.status_code != 200:
            return "451 CRM could not accept delivery"
        self.delivered = response.json()
        return "250 Stored by CRM"


def smtp_delivery():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    receiver = IncomingMail()
    controller = Controller(receiver, hostname="127.0.0.1", port=port)
    controller.start()
    try:
        letter = EmailMessage()
        letter["From"] = "synthetic-buyer@example.invalid"
        letter["To"] = "pilot@example.invalid"
        letter["Message-ID"] = "<synthetic-window-smtp@example.invalid>"
        letter.set_content("SMTP pilot window inquiry")
        with smtplib.SMTP("127.0.0.1", port, timeout=10) as smtp:
            smtp.send_message(letter)
            smtp.send_message(letter)
        assert receiver.delivered["duplicate"] is True
        return receiver.delivered["id"]
    finally:
        controller.stop()


def browser_check(inbound):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("P1_CHROMIUM"),
                                     args=["--no-sandbox"])
        page = browser.new_page()
        page.goto(crm + "/work?section=sales")
        page.get_by_label("Логин или почта", exact=True).fill(accounts["director"]["login"])
        page.get_by_label("Пароль", exact=True).fill(accounts["director"]["password"])
        page.get_by_role("button", name="Войти", exact=True).click()
        board = page.get_by_role("region", name="Этапы воронки продаж")
        board.wait_for(timeout=20000)
        live_update = {"update_id": 2, "message": {
            "chat": {"id": 881002, "type": "private", "first_name": "Pilot Telegram live"},
            "from": {"is_bot": False}, "message_id": 12, "text": "Pilot card while the board is open",
        }}
        live = require(httpx.post(api + "/crm/ingress/telegram", json=live_update, headers=telegram_headers))
        board.get_by_role("button", name="Чат с клиентом · Pilot Telegram live", exact=True).wait_for(timeout=15000)
        board.get_by_role("button", name="Чат с клиентом · Pilot Telegram buyer", exact=True).click()
        page.get_by_role("log", name="История переписки").get_by_text(inbound, exact=True).wait_for(timeout=15000)
        if screenshot := os.environ.get("P1_CRM_SCREENSHOT"):
            page.screenshot(path=screenshot)

        # The existing CRM navigation must reach a local-only calculator placeholder.
        calculation_requests = []

        def observe_request(request):
            url = urlsplit(request.url)
            if (url.hostname == "proizvodstvo1-calculator.invalid"
                    or url.path.startswith(("/api/calculate/", "/api/work/project-calculation/", "/api/spk/"))):
                calculation_requests.append(url.path)

        page.on("request", observe_request)
        page.keyboard.press("Escape")
        page.get_by_role("button", name="Все разделы", exact=True).click()
        page.get_by_role("button", name="Калькулятор СПК").click()
        panel = page.locator("section.p1-panel").filter(has=page.get_by_role("heading", name="Калькулятор СПК"))
        assert panel.get_by_role("status").inner_text() == ""
        panel.get_by_role("button", name="Рассчитать", exact=True).click()
        expect(panel.get_by_role("status")).to_have_text("Расчёт пока недоступен")
        assert panel.locator("iframe, a").count() == 0
        assert calculation_requests == [], calculation_requests
        print("Calculator placeholder shown; calculator requests: 0")
        browser.close()
        return live["id"]


if "--restarted" in sys.argv:
    data = json.load(open(evidence_file))
    with signed_in("director") as director:
        verify_chat(director, data["converted_order"], data["messages"], "order")
    print(json.dumps({"after_restart": data["converted_order"], "messages": len(data["messages"])}))
    sys.exit()

inbound = "Pilot Telegram window inquiry"
update = {"update_id": 1, "message": {"chat": {"id": 881001, "type": "private", "first_name": "Pilot Telegram buyer"},
          "from": {"is_bot": False}, "message_id": 11, "text": inbound}}
with httpx.Client(timeout=20, trust_env=False) as transport:
    require(transport.get(api + "/crm/snapshot"), 403)
    require(transport.post(api + "/crm/ingress/telegram", json=update), 403)
    first = require(transport.post(api + "/crm/ingress/telegram", headers=telegram_headers, json=update))
    duplicate = require(transport.post(api + "/crm/ingress/telegram", headers=telegram_headers, json=update))
    assert duplicate == {**first, "duplicate": True}
    avito_payload = {"thread_id": "pilot-chat-2", "message_id": "pilot-message-2",
                     "client": "Pilot Avito buyer", "text": "Avito pilot window inquiry"}
    require(transport.post(api + "/crm/ingress/avito", json=avito_payload), 403)
    avito_headers = {"Authorization": "Bearer " + os.environ["P1_CRM_AVITO_GATEWAY_TOKEN"]}
    avito = require(transport.post(api + "/crm/ingress/avito", headers=avito_headers, json=avito_payload))
    assert require(transport.post(api + "/crm/ingress/avito", headers=avito_headers, json=avito_payload)) == {**avito, "duplicate": True}
    require(transport.post(api + "/crm/ingress/avito", headers=avito_headers,
                           json={**avito_payload, "text": "Changed duplicate"}), 409)
mail = smtp_delivery()
card = first["id"]
notes = ["Concurrent director note", "Concurrent manager note"]
with signed_in("director") as director, signed_in("manager") as manager, signed_in("engineer") as engineer:
    board = require(director.get(crm + "/api/work/overview?startup=1"))
    for deal_id in (card, avito["id"], mail):
        assert sum(item["id"] == deal_id for item in board["inquiries"]) == 1
    legacy = require(director.get(crm + "/api/work/client-conversation/order/P1-SYNTHETIC"))
    assert any(item["text"] == "Synthetic migrated note" for item in legacy["messages"])
    path = crm + "/api/work/client-conversation/inquiry/" + card
    require(engineer.get(path), 403)
    ids = [str(uuid.uuid4()), str(uuid.uuid4())]
    with ThreadPoolExecutor(2) as pool:
        futures = [pool.submit(client.post, path, json={"id": key, "channel": "note", "text": text})
                   for client, key, text in zip((director, manager), ids, notes)]
        for future in futures:
            assert require(future.result()) == {"status": "saved"}
    verify_chat(director, card, [inbound, *notes])
    verify_chat(manager, card, [inbound, *notes])
    assert require(manager.post(path, json={"id": ids[1], "channel": "note", "text": notes[1]})) == {"status": "saved"}
    require(director.post(path, json={"id": ids[1], "channel": "note", "text": notes[1]}), 409)
    cards = {item["id"]: item for item in board["inquiries"]}
    changed = []
    for deal_id, marker in ((avito["id"], "Concurrent Avito edit"), (mail, "Concurrent mail edit")):
        old = cards[deal_id]
        changed.append({field: old[field] for field in ("id", "revision", "client", "phone", "source",
                                                       "subject", "status", "callback")} | {"note": marker})
    with ThreadPoolExecutor(2) as pool:
        futures = [pool.submit(client.post, crm + "/api/work/inquiry-update", json=edit)
                   for client, edit in zip((director, manager), changed)]
        for future, edit in zip(futures, changed):
            assert require(future.result()) == {"id": edit["id"]}
    current = require(director.get(crm + "/api/work/overview?startup=1"))
    for edit in changed:
        updated = next(item for item in current["inquiries"] if item["id"] == edit["id"])
        assert updated["revision"] == edit["revision"] + 1 and edit["note"] in updated["history"][-1]["text"]
    require(director.post(crm + "/api/work/inquiry-update", json=changed[0]), 409)

live_card = browser_check(inbound)
with signed_in("director") as director:
    request = {"id": card, "revision": 1, "title": "Pilot converted window", "address": "Synthetic address",
               "system": "Pilot profile", "quantity": 1, "area": 1, "due": "2030-01-02"}
    order = require(director.post(crm + "/api/work/inquiry-convert", json=request))
    assert require(director.post(crm + "/api/work/inquiry-convert", json=request)) == order
    verify_chat(director, order["id"], [inbound, *notes], "order")
if os.environ.get("P1_CHECK_PROCUREMENT") == "1":
    with psycopg.connect(os.environ["P1_DATABASE_URL"]) as db:
        revision = db.execute("SELECT revision FROM crm_deal WHERE id=%s", (order["id"],)).fetchone()[0]
    endpoint = api + "/procurement/orders/" + order["id"] + "/specifications"
    key = str(uuid.uuid4())
    headers = {"Idempotency-Key": key}
    data = {"deal_revision": revision, "items": [{"item_code": "P1-PILOT-PROFILE", "quantity": "6"}]}
    assert httpx.post(endpoint, headers=headers, json=data, timeout=5).status_code == 401
    with signed_in("manager") as manager:
        require(manager.post(endpoint, headers=headers, json=data), 403)
    with signed_in("director") as director:
        require(director.post(endpoint, headers=headers, json=data | {"deal_revision": revision + 1}), 409)
        saved = require(director.post(endpoint, headers=headers, json=data))
        assert saved["id"] == key and saved["deal_id"] == order["id"]
        assert require(director.post(endpoint, headers=headers, json=data)) == saved
        assert require(director.get(endpoint + "/" + key)) == saved
        require(director.post(endpoint, headers=headers, json=data | {
            "items": [{"item_code": "P1-PILOT-PROFILE", "quantity": "7"}]}), 409)
        require(director.post(endpoint, headers={"Idempotency-Key": str(uuid.uuid4())}, json=data), 409)
    with psycopg.connect(os.environ["P1_DATABASE_URL"]) as db:
        assert db.execute("SELECT COUNT(*) FROM procurement_specification WHERE deal_id=%s",
                          (order["id"],)).fetchone()[0] == 1
        assert db.execute("SELECT COUNT(*) FROM action_log WHERE operation=%s AND target=%s",
                          ("procurement.spec.approve", key)).fetchone()[0] == 1
    if handoff_path := os.environ.get("P1_PROCUREMENT_EXPORT"):
        with open(handoff_path, "w") as handoff:
            json.dump({attr: saved[attr] for attr in ("id", "deal_id", "items")}, handoff)
    print("Approved material specification linked to CRM order; RBAC, audit and replay verified")
with psycopg.connect(os.environ["P1_DATABASE_URL"]) as db:
    assert db.execute("SELECT COUNT(*) FROM crm_delivery").fetchone()[0] == 4
    assert db.execute("SELECT linked_order_id FROM crm_deal WHERE id=%s", (card,)).fetchone()[0] == order["id"]
    assert db.execute("SELECT COUNT(*) FROM crm_message WHERE deal_id=%s", (card,)).fetchone()[0] == 4
data = {"telegram_card": card, "telegram_message": first["message_id"], "avito_card": avito["id"],
        "mail_card": mail, "live_card": live_card, "converted_order": order["id"], "messages": [inbound, *notes], "browser": "existing sales board and chat"}
with open(evidence_file, "w") as file:
    json.dump(data, file)
print(json.dumps(data))
