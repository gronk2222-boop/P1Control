"""Browser acceptance for the ordinary local P1Control launcher."""
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.environ.get("P1_PARTNER_TEST_URL", "http://127.0.0.1:15182")
screens = os.environ.get("P1_PARTNER_SCREENSHOTS")
order = "ДЕМО-001"
project = "Панорамное остекление"
client = "ДЕМО · Сосновый квартал"
restart_only = os.environ.get("P1_PARTNER_RESTART_ONLY") == "1"
if screens:
    Path(screens).mkdir(parents=True, exist_ok=True)


def shot(page, name):
    if screens:
        page.screenshot(path=str(Path(screens) / (name + ".png")), animations="disabled")


def login(page):
    page.goto(base + "/work?section=sales")
    page.get_by_label("Логин или почта").fill("p1-demo")
    page.get_by_label("Пароль", exact=True).fill("P1-demo-2026!")
    page.get_by_role("button", name="Войти", exact=True).click()
    expect(page.get_by_role("region", name="Воронка продаж")).to_be_visible()


def cabinet(page, name):
    nav = page.get_by_role("navigation", name="Навигация по CRM")
    nav.get_by_role("button", name="Все разделы", exact=True).click()
    directory = page.locator(".p1-all-sections")
    expect(directory).to_be_visible(timeout=12000)
    directory.get_by_role("searchbox", name="Найти раздел").fill(name)
    directory.get_by_role("button", name=name, exact=False).first.click()
    expect(directory).to_have_count(0)


def dossier(page):
    panel = page.get_by_role("region", name=f"Документы заказа {order}", exact=True)
    expect(panel).to_be_visible()
    expect(panel).to_contain_text(project)
    expect(panel).to_contain_text(client)
    return panel


def expand(page):
    panel = dossier(page)
    panel.get_by_role("button", name=f"Открыть заказ {order}", exact=True).click()
    return panel


def assert_no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
    overflow = page.evaluate("""() => [...document.querySelectorAll(
      '.p1-topbar, .p1-location-bar button, .p1-heading, .p1-case-header, .p1-case-docs button, .p1-accounting-record, .p1-order-card, .p1-ops-card'
    )].filter(node => node.getClientRects().length && node.scrollWidth - node.clientWidth > 2)
      .map(node => [node.className, node.clientWidth, node.scrollWidth, node.textContent.slice(0, 100)])""")
    assert not overflow, overflow


def sales_case(page):
    board = page.get_by_role("region", name="Этапы воронки продаж")
    expect(board).to_be_visible()
    board.get_by_role("button", name=f"Чат с клиентом · {client}", exact=True).click()
    case = dossier(page)
    expect(page.get_by_role("log", name="История переписки")).to_contain_text("Нужны шесть оконных блоков")
    expect(page.get_by_role("log", name="История переписки")).to_contain_text("КП ДЕМО-КП-001 условно")
    return case


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("P1_CHROMIUM"),
                                 args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
    page.set_default_timeout(12000)
    assert page.request.get(base + "/api/work/overview").status == 401
    page.goto(base + "/work?section=sales")
    auth = page.locator("main.p1-auth")
    expect(auth).to_be_visible()
    assert abs(auth.bounding_box()["x"]) < 1 and auth.bounding_box()["width"] == 1440
    shot(page, "01-login-desktop")

    for width in (320, 390, 688):
        mobile = browser.new_page(viewport={"width": width, "height": 844}, reduced_motion="reduce")
        mobile.goto(base + "/work?section=sales")
        expect(mobile.get_by_label("Логин или почта")).to_be_visible()
        visual = mobile.locator(".p1-auth-visual").bounding_box()
        content = mobile.locator(".p1-auth-content").bounding_box()
        assert content["width"] == width and content["y"] >= visual["y"] + visual["height"] - 1
        assert mobile.evaluate("document.documentElement.scrollWidth") == width
        assert mobile.locator(".p1-auth-orbit-a").evaluate("(el) => getComputedStyle(el).animationName") == "none"
        if width == 390:
            shot(mobile, "02-login-mobile")
            mobile.get_by_role("button", name="Включить тёмную тему").click()
            expect(mobile.locator("html")).to_have_attribute("data-p1-theme", "dark")
            mobile.get_by_role("button", name="Включить светлую тему").click()
            mobile.reload()
            expect(mobile.locator("html")).to_have_attribute("data-p1-theme", "light")
        mobile.close()

    animated = browser.new_page(viewport={"width": 1200, "height": 800}, reduced_motion="no-preference")
    animated.goto(base + "/work?section=sales")
    visual = animated.locator(".p1-auth-visual")
    expect(animated.get_by_label("Логин или почта")).to_be_enabled()
    visual.hover(position={"x": 40, "y": 60})
    expect(visual).to_have_attribute("style", re.compile(r"--p1-auth-x:"))
    assert visual.locator(".p1-auth-orbit-a").evaluate("(el) => getComputedStyle(el).animationName") == "p1-auth-breathe"
    animated.close()

    login(page)
    nav = page.get_by_role("navigation", name="Навигация по CRM")
    expect(page.get_by_role("button", name="Демо ERP", exact=True)).to_have_count(0)
    sales_case(page)
    shot(page, "03-sales-deal-chat")
    page.keyboard.press("Escape")
    expect(page.get_by_role("log", name="История переписки")).to_have_count(0)
    nav.get_by_role("button", name="Объекты", exact=True).click()
    page.get_by_role("button", name=project, exact=False).filter(has_text=order).first.click()
    dossier(page)
    page.keyboard.press("Escape")

    cabinet(page, "Бухгалтерия")
    expect(page.get_by_role("heading", name="Бухгалтерия по объектам")).to_be_visible()
    page.get_by_role("button", name=order, exact=False).filter(has_text=client).first.click()
    accounting = dossier(page)
    expect(accounting.get_by_role("button", name="Счёт-фактура клиента", exact=False)).to_have_count(1)
    if restart_only:
        print("Restart preserved one linked CRM case, its chat and one client invoice.")
        browser.close()
        raise SystemExit(0)

    accounting.locator("summary").click()
    expect(accounting).to_contain_text("Бригада подтвердила выезд")
    accounting.locator("summary").click()
    shot(page, "04-accounting-documents")
    documents = accounting.locator(".p1-case-docs button")
    assert documents.count() == 19
    page.evaluate("""() => {
        const open = window.open.bind(window);
        window.open = (...args) => {
            const view = open(...args);
            if (view) view.print = () => { view.document.body.dataset.printRequested = 'yes'; };
            return view;
        };
    }""")
    for row in documents.all():
        title = row.locator("strong").inner_text()
        row.click()
        doc = page.get_by_role("dialog", name=title, exact=True)
        expect(doc).to_contain_text("Учебный образец без юридической силы")
        expect(doc.locator("time")).to_be_visible()
        expect(doc.locator("dl dt").first).to_be_visible()
        with page.expect_download() as downloaded:
            doc.get_by_role("button", name="Скачать документ").click()
        output = Path(downloaded.value.path()).read_text()
        assert title in output and order in output and "ДЕМО" in output
        if title == "Счёт-фактура клиента":
            expect(doc).to_contain_text("Итого")
            shot(page, "05-client-invoice")
            with page.expect_popup() as printed:
                doc.get_by_role("button", name="Печать", exact=True).click()
            print_view = printed.value
            expect(print_view.locator("body")).to_have_attribute("data-print-requested", "yes")
            print_view.close()
            doc.get_by_role("button", name="ДЕМО-СЧ-001", exact=True).click()
            doc = page.get_by_role("dialog", name="Счёт на оплату", exact=True)
            expect(doc).to_contain_text("Учебная оплата зарегистрирована")
        doc.get_by_role("button", name="Закрыть документ").click()

    cabinet(page, "Инженеры")
    page.locator(".p1-ops-card").filter(has_text=order).get_by_role("button", name="Открыть объект", exact=True).click()
    engineering = dossier(page)
    expect(engineering).to_contain_text("Спецификация ПТО")
    cabinet(page, "Материалы и закупки")
    expect(expand(page)).to_contain_text("Счёт поставщика")
    cabinet(page, "Поставщики")
    expect(page.get_by_text("ДЕМО · АлюмКомплект Учебный", exact=False).first).to_be_visible()
    cabinet(page, "Склад")
    stock = expand(page)
    balances = stock.get_by_role("list", name="Остатки учебных партий")
    for sku in ("ДЕМО-ПАРТ-profile", "ДЕМО-ПАРТ-glass"):
        expect(balances.get_by_role("listitem").filter(has_text=sku)).to_contain_text("0 шт.")
    for sku, amount in (("ДЕМО-СВОБ-ПР", "28"), ("ДЕМО-СВОБ-СТ", "14")):
        expect(balances.get_by_role("listitem").filter(has_text=sku)).to_contain_text(amount + " шт.")
    expect(stock.get_by_role("list", name="Движения материалов")).to_contain_text("Расход закупленной партии")
    native_stock = page.request.get(base + "/api/work/stock").json()
    assert any(r["orderId"] == order and r["direction"] == "in" for r in native_stock["rows"])
    assert any(r["orderId"] == order and r["direction"] == "out" for r in native_stock["rows"])
    assert all(r["quantity"] == 0 for r in native_stock["balances"] if r["sku"].startswith("ДЕМО-ПАРТ-"))
    shot(page, "06-stock")
    cabinet(page, "Цех")
    expect(expand(page)).to_contain_text("Выпуск завершён")
    cabinet(page, "Логистика")
    logistics = expand(page)
    expect(logistics).to_contain_text("ТТН входящей поставки")
    expect(logistics).to_contain_text("ТТН исходящей доставки")
    cabinet(page, "Монтаж объектов")
    mount = expand(page)
    expect(mount).to_contain_text("Бригада назначена · на выезде")
    expect(mount).to_contain_text("Заявка на монтаж")

    page.get_by_role("button", name="Включить тёмную тему").click()
    expect(page.locator("html")).to_have_attribute("data-p1-theme", "dark")
    assert page.locator(".p1-case").evaluate("(el) => getComputedStyle(el).backgroundColor") == "rgb(24, 39, 51)"
    for width in (1440, 1024, 688, 390, 320):
        page.set_viewport_size({"width": width, "height": 850})
        assert_no_overflow(page)
    page.set_viewport_size({"width": 688, "height": 900})
    shot(page, "07-installation-dark-688")
    for section in ("Инженеры", "Материалы и закупки", "Склад", "Цех", "Бухгалтерия", "Логистика", "Монтаж объектов"):
        cabinet(page, section)
        expect(page.locator("html")).to_have_attribute("data-p1-theme", "dark")
        assert_no_overflow(page)
    page.reload()
    expect(page.get_by_role("button", name="Включить светлую тему")).to_be_visible()
    expect(page.locator("html")).to_have_attribute("data-p1-theme", "dark")
    sales_case(page)
    assert_no_overflow(page)
    shot(page, "08-crm-chat-dark")
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Включить светлую тему").click()
    expect(page.locator("html")).to_have_attribute("data-p1-theme", "light")
    page.reload()
    expect(page.get_by_role("button", name="Включить тёмную тему")).to_be_visible()
    expect(page.locator("html")).to_have_attribute("data-p1-theme", "light")

    page.set_viewport_size({"width": 1440, "height": 1000})
    cabinet(page, "Интеграция 1С")
    simulator = page.get_by_role("button", name="Прогнать в имитаторе")
    simulator.click()
    expect(page.get_by_role("status")).to_contain_text("Принято локальным имитатором")
    simulator.click()
    expect(page.get_by_role("status")).to_contain_text("Повтор распознан")
    cabinet(page, "Калькулятор СПК")
    page.get_by_role("button", name="Рассчитать", exact=True).click()
    expect(page.get_by_role("status")).to_contain_text("Расчёт пока недоступен")
    assert page.request.post(base + "/api/work/client-conversation/order/" + order,
                             data={"channel": "note", "text": "Test"}, headers={"Origin": base}).status == 403
    browser.close()
    print("Partner demo: CRM, native cabinets, complete document set, warehouse, theme, widths, chat, 1C and calculator OK.")
