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
