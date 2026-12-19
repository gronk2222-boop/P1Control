"""Execute against a disposable ERPNext site using its standard document lifecycle."""
import datetime as dt
import json
import os
import uuid

import frappe
from erpnext.manufacturing.doctype.work_order.work_order import make_stock_entry
from erpnext.setup.setup_wizard.setup_wizard import setup_complete

COMPANY = "P1 Synthetic Pilot"
SITE = "pilot.localhost"


def insert(doctype, **fields):
    return frappe.get_doc({"doctype": doctype, **fields}).insert()


def submit(doctype, **fields):
    return insert(doctype, **fields).submit()


def stock(item, warehouse):
    return float(frappe.db.get_value("Bin", {"item_code": item, "warehouse": warehouse}, "actual_qty") or 0)


def run():
    today = dt.date.today()
    if not frappe.db.exists("Company", COMPANY):
        setup_complete(frappe._dict(
            company_name=COMPANY, company_abbr="P1T", country="United States",
            currency="USD", domain="Manufacturing", chart_of_accounts="Standard",
            fy_start_date=f"{today.year}-01-01", fy_end_date=f"{today.year}-12-31",
        ))
        frappe.db.commit()

    suffix = uuid.uuid4().hex[:12]
    profile, window = f"P1-PROFILE-{suffix}", f"P1-WINDOW-{suffix}"
    company = frappe.get_doc("Company", COMPANY)
    stores = company.default_warehouse or "Stores - P1T"
    finished = "Finished Goods - P1T"
    wip = "Work In Progress - P1T"
    for code in (profile, window):
        insert("Item", item_code=code, item_name=code, item_group="All Item Groups",
               stock_uom="Nos", is_stock_item=1, valuation_rate=10)
    customer = insert("Customer", customer_name=f"Synthetic Window Buyer {suffix}",
                      customer_type="Company", customer_group="All Customer Groups", territory="All Territories")
    supplier = insert("Supplier", supplier_name=f"Synthetic Profile Supplier {suffix}",
                      supplier_group="All Supplier Groups", supplier_type="Company")

    sale = submit("Sales Order", company=COMPANY, customer=customer.name,
                  transaction_date=today, delivery_date=today,
                  items=[dict(item_code=window, qty=1, rate=100, warehouse=finished, delivery_date=today)])
    assert sale.docstatus == 1 and sale.items[0].item_code == window and sale.items[0].qty == 1

    stock_before = stock(profile, stores)
    purchase = submit("Purchase Order", company=COMPANY, supplier=supplier.name,
                      transaction_date=today, schedule_date=today,
                      items=[dict(item_code=profile, qty=10, rate=10, warehouse=stores, schedule_date=today)])
    receipt = submit("Purchase Receipt", company=COMPANY, supplier=supplier.name,
                     posting_date=today, items=[dict(item_code=profile, qty=10, rate=10,
                     warehouse=stores, purchase_order=purchase.name, purchase_order_item=purchase.items[0].name)])
    purchase.reload()
    received = stock(profile, stores)
    assert receipt.docstatus == 1 and received == stock_before + 10 and purchase.per_received == 100

    bom = submit("BOM", company=COMPANY, item=window, quantity=1, is_active=1, is_default=1,
                 items=[dict(item_code=profile, qty=2, rate=10, source_warehouse=stores)])
    order = submit("Work Order", company=COMPANY, production_item=window, qty=1, bom_no=bom.name,
                   sales_order=sale.name, sales_order_item=sale.items[0].name, source_warehouse=stores,
                   fg_warehouse=finished, wip_warehouse=wip, skip_transfer=1)
    finished_before = stock(window, finished)
    manufacture = frappe.get_doc(make_stock_entry(order.name, "Manufacture", 1)).insert().submit()
    order.reload()
    profile_after, finished_after = stock(profile, stores), stock(window, finished)
    assert manufacture.docstatus == 1 and order.produced_qty == 1 and order.status == "Completed"
    assert profile_after == received - 2 and finished_after == finished_before + 1
    frappe.db.commit()
    print(json.dumps({
        "company": COMPANY,
        "sales_order": sale.name, "window": window, "sold_qty": sale.items[0].qty,
        "profile": profile, "purchase_order": purchase.name, "purchase_receipt": receipt.name,
        "stock_before": stock_before, "stock_after_receipt": received,
        "bom": bom.name, "work_order": order.name, "work_order_status": order.status,
        "manufacture_entry": manufacture.name, "stock_after_manufacture": profile_after,
        "finished_before": finished_before, "finished_after": finished_after,
    }, default=str))


os.chdir("sites")
frappe.init(site=SITE, sites_path=".")
frappe.connect()
frappe.set_user("Administrator")
try:
    run()
finally:
    frappe.destroy()
