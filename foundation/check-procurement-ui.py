"""Chromium acceptance of the verified ERPNext evidence inside the existing CRM."""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

director = json.loads(Path(sys.argv[1]).read_text())["director"]
proof = json.loads(Path(os.environ["P1_PROCUREMENT_EVIDENCE_FILE"]).read_text())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("P1_CHROMIUM"),
                                 args=["--no-sandbox"])
    page = browser.new_page()
    page.goto(os.environ["P1_CRM_URL"] + "/work")
    page.get_by_label("Логин или почта", exact=True).fill(director["login"])
    page.get_by_label("Пароль", exact=True).fill(director["password"])
    page.get_by_role("button", name="Войти", exact=True).click()
    page.get_by_role("button", name="Все разделы", exact=True).first.click()
    page.get_by_role("main").get_by_role("button", name="Склад и накладные", exact=True).first.click()
    panel = page.get_by_role("region", name="Тест закупки и склада")
    expect(panel.get_by_role("status")).to_have_text("Документы подтверждены тестовым прогоном ERPNext.", timeout=15000)
    for value in (proof["crm_order_id"], proof["specification_id"], proof["erpnext"]["stock_reservation"]):
        expect(panel.get_by_text(value, exact=False)).to_be_visible()
    expect(panel.get_by_text("В резерве: 6 шт.", exact=True)).to_be_visible()
    expect(panel.get_by_text("Свободно: 0 шт.", exact=True)).to_be_visible()
    print("CRM Stock screen displayed the verified ERPNext reservation and document links")

    page.get_by_role("button", name="Все разделы", exact=True).first.click()
    page.get_by_role("main").get_by_role("button", name="Интеграция 1С", exact=True).first.click()
    onec = page.locator("section.p1-panel").filter(has=page.get_by_role("heading", name="Интеграция 1С", exact=True))
    expect(onec.get_by_text("Тестовый режим · 1С не подключена")).to_be_visible()
    onec.get_by_role("button", name="Склад", exact=True).click()
    onec.get_by_role("button", name="Проверить пакет", exact=True).click()
    packet = json.loads(onec.locator('pre[aria-label="Готовый тестовый пакет"]').inner_text())
    assert packet["document"]["available"] == 2
    run = onec.get_by_role("button", name="Прогнать в имитаторе", exact=True)
    run.click()
    expect(onec.get_by_role("status")).to_contain_text("Принято локальным имитатором")
    run.click()
    expect(onec.get_by_role("status")).to_contain_text("Повтор распознан")
    editor = onec.get_by_role("textbox", name="Учебный документ JSON")
    doc = json.loads(editor.input_value())
    doc["onHand"] = 7
    editor.fill(json.dumps(doc))
    run.click()
    expect(onec.get_by_role("status")).to_contain_text("Конфликт")
    print("1C training screen verified: stock package, duplicate recognition and changed-ID conflict")

