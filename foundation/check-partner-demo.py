"""Browser acceptance against the ordinary WSL demo launcher."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.environ.get("P1_PARTNER_TEST_URL", "http://127.0.0.1:15182")
screens = os.environ.get("P1_PARTNER_SCREENSHOTS")
if screens:
    Path(screens).mkdir(parents=True, exist_ok=True)


def shot(page, name):
    if screens:
        page.screenshot(path=str(Path(screens) / (name + ".png")), animations="disabled")


def open_demo(page):
    page.get_by_role("button", name="Демо ERP", exact=True).first.click()
    expect(page.get_by_role("heading", name="Путь заказа")).to_be_visible()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("P1_CHROMIUM"),
                                 args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
    assert page.request.get(base + "/api/work/partner-demo").status == 401
    page.goto(base + "/work?section=sales")
    login = page.locator("main.p1-auth")
    expect(login).to_be_visible()
    assert abs(login.bounding_box()["x"]) < 1 and login.bounding_box()["width"] == 1440
    shot(page, "01-login-desktop")
    mobile = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    mobile.goto(base + "/work?section=sales")
    expect(mobile.get_by_label("Логин или почта")).to_be_visible()
    assert mobile.locator("main.p1-auth").bounding_box()["width"] == 390
    assert mobile.evaluate("document.documentElement.scrollWidth") == 390
    visual = mobile.locator(".p1-auth-visual").bounding_box()
    content = mobile.locator(".p1-auth-content").bounding_box()
    assert content["width"] == 390 and content["y"] >= visual["y"] + visual["height"] - 1
    shot(mobile, "02-login-mobile")
    mobile.close()

    page.get_by_label("Логин или почта").fill("p1-demo")
    page.get_by_label("Пароль", exact=True).fill("P1-demo-2026!")
    page.get_by_role("button", name="Войти", exact=True).click()
    board = page.get_by_role("region", name="Этапы воронки продаж")
    expect(board).to_be_visible()
    board.get_by_role("button", name="Чат с клиентом · ДЕМО · Окна у парка", exact=True).click()
    expect(page.get_by_role("log", name="История переписки")).to_contain_text("Нужно 3 окна")
    page.get_by_role("button", name="Открыть в Демо ERP").click()
    expect(page.get_by_role("heading", name="Путь заказа")).to_be_visible()
    page.get_by_label("Количество окон").fill("3")
    page.get_by_role("button", name="Создать демозаявку").click()
    card = page.get_by_role("region", name="Карточка учебного заказа")
    expect(card).to_contain_text("Окна для учебного шоурума")
    for action in [
        "Квалифицировать заявку", "Создать сделку и заказ", "Выпустить счёт и договор",
        "Отметить учебную оплату", "Проверить склад и закупку", "Принять поставку и зарезервировать",
        "Запустить производство", "Выпустить изделия", "Подготовить доставку", "Подтвердить отгрузку",
    ]:
        card.get_by_role("button", name=action, exact=True).click()
    expect(card).to_contain_text("Отгружен")
    expect(card.get_by_role("button", name="Счёт-фактура", exact=False)).to_have_count(1)
    card.get_by_role("button", name="Повторить событие отгрузки").click()
    expect(page.get_by_role("status")).to_contain_text("Повтор распознан")
    expect(card.get_by_role("button", name="Счёт-фактура", exact=False)).to_have_count(1)
    shot(page, "03-order-shipped")

    for label in ("Счёт на оплату", "Договор поставки", "Счёт-фактура"):
        card.get_by_role("button", name=label, exact=False).click()
        doc = page.get_by_role("dialog", name=label)
        expect(doc).to_contain_text("Учебный образец без юридической силы")
        expect(doc).to_contain_text("Итого")
        with page.expect_download() as downloaded:
            doc.get_by_role("button", name="Скачать документ").click()
        output = Path(downloaded.value.path()).read_text()
        assert "ДЕМО" in output and "Итого" in output
        if label == "Договор поставки":
            expect(doc).to_contain_text("Условия учебной поставки")
            assert "Условия учебной поставки" in output
        if label == "Счёт-фактура":
            shot(page, "04-invoice")
            page.evaluate("""() => {
                const open = window.open.bind(window);
                window.open = (...args) => {
                    const view = open(...args);
                    if (view) view.print = () => { view.document.body.dataset.printRequested = 'yes'; };
                    return view;
                };
            }""")
            with page.expect_popup() as printed:
                doc.get_by_role("button", name="Печать", exact=True).click()
            print_view = printed.value
            expect(print_view.locator("body")).to_have_attribute("data-print-requested", "yes")
            expect(print_view.get_by_role("heading", name="Счёт-фактура", exact=False)).to_be_visible()
            print_view.close()
            doc.get_by_role("button", name="ДЕМО-СЧ-", exact=False).click()
            doc = page.get_by_role("dialog", name="Счёт на оплату")
            expect(doc).to_contain_text("Оплачено в демо")
        doc.get_by_role("button", name="Закрыть документ").click()

    page.get_by_role("button", name="Новая демозаявка").click()
    page.get_by_label("Учебный клиент").fill("ДЕМО · Вторая заявка")
    page.get_by_label("Название объекта").fill("Учебный офис")
    page.get_by_role("button", name="Создать демозаявку").click()
    expect(card).to_contain_text("Учебный офис")
    expect(card.get_by_role("button", name="Квалифицировать заявку")).to_be_visible()

    page.reload()
    open_demo(page)
    expect(card).to_contain_text("Окна для учебного шоурума")
    expect(card).to_contain_text("Отгружен")
    assert page.request.post(base + "/api/work/partner-demo", data={"action": "create"},
                             headers={"Origin": "https://example.invalid"}).status == 403
    demo_tabs = page.get_by_role("group", name="Разделы демонстрации")
    for name in ("Склад", "Закупки", "Производство", "Логистика", "Документы"):
        demo_tabs.get_by_role("button", name=name, exact=True).click()
        expect(page.get_by_role("heading", name="Учебный склад" if name == "Склад" else name + " · ДЕМО")).to_be_visible()
    page.get_by_role("button", name="Все разделы", exact=True).first.click()
    page.get_by_role("button", name="Интеграция 1С", exact=False).first.click()
    simulator = page.get_by_role("button", name="Прогнать в имитаторе")
    simulator.click()
    expect(page.get_by_role("status")).to_contain_text("Принято локальным имитатором")
    simulator.click()
    expect(page.get_by_role("status")).to_contain_text("Повтор распознан")
    page.get_by_role("button", name="Все разделы", exact=True).first.click()
    page.get_by_role("button", name="Калькулятор СПК", exact=False).first.click()
    page.get_by_role("button", name="Рассчитать", exact=True).click()
    expect(page.get_by_role("status")).to_contain_text("Расчёт пока недоступен")
    browser.close()
    print("Partner demo: login desktop/mobile, CRM chat, both lead forms, shipment, single invoice, download and print, reload, 1C and calculator OK")
