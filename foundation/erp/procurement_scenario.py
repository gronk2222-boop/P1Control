"""Isolated ERPNext purchase-and-reservation proof, not a production integration."""
import datetime as dt
import json
import os
import re
from uuid import UUID

import frappe
from erpnext.setup.setup_wizard.setup_wizard import setup_complete

COMPANY = "P1 Synthetic Pilot"
WAREHOUSE = "Stores - P1T"
TODAY = dt.date.today()
QTY = 6


def submit(doctype, **fields):
    return frappe.get_doc(dict(doctype=doctype, **fields)).insert().submit()


def actual(item):
    return float(frappe.db.get_value("Bin", {"item_code": item, "warehouse": WAREHOUSE},
                                    "actual_qty") or 0)


def one(doctype, filters):
    rows = frappe.get_all(doctype, filters=filters, pluck="name", limit=2)
    if len(rows) != 1:
        raise RuntimeError(f"Expected exactly one {doctype} for the synthetic order")
    return rows[0]


def snapshot(sale, item, replay):
    req = one("Material Request Item", {"sales_order": sale.name, "docstatus": 1})
    req_doc = frappe.get_doc("Material Request Item", req)
    po_line = one("Purchase Order Item", {"material_request_item": req, "docstatus": 1})
    po_doc = frappe.get_doc("Purchase Order Item", po_line)
    receipt_line = one("Purchase Receipt Item", {"purchase_order_item": po_line, "docstatus": 1})
    receipt_doc = frappe.get_doc("Purchase Receipt Item", receipt_line)
    reserve = one("Stock Reservation Entry", {
        "voucher_type": "Sales Order", "voucher_no": sale.name,
        "voucher_detail_no": sale.items[0].name, "docstatus": 1})
    reserved = float(frappe.db.get_value("Stock Reservation Entry", reserve, "reserved_qty"))
    balance = actual(item)
    assert req_doc.qty == po_doc.qty == receipt_doc.qty == 4
    assert balance == reserved == QTY and sale.items[0].item_code == item
    return dict(order=sale.name, deal_ref=sale.po_no, item=item, required=QTY,
                initial=2, shortage=4, material_request=req_doc.parent, purchase_order=po_doc.parent,
                purchase_receipt=receipt_doc.parent, stock_reservation=reserve, on_hand=balance,
                reserved=reserved, available=balance-reserved, replay=replay)


def run(key, deal_ref=None):
    # This script never runs on any site other than the disposable local pilot.
    # A DB lock covers discovery and document creation, including concurrent replays.
    lock = f"p1stage4:{key.hex}"
    if frappe.db.sql("SELECT GET_LOCK(%s, 15)", lock)[0][0] != 1:
        raise RuntimeError("Pilot lock unavailable")
    try:
        if not frappe.db.exists("Company", COMPANY):
            setup_complete(frappe._dict(
                company_name=COMPANY, company_abbr="P1T", country="United States",
                currency="USD", domain="Manufacturing", chart_of_accounts="Standard",
                fy_start_date=f"{TODAY.year}-01-01", fy_end_date=f"{TODAY.year}-12-31"))
            frappe.db.commit()
        frappe.db.set_single_value("Stock Settings", "enable_stock_reservation", 1)
        item = f"P1-PROCUREMENT-{key.hex}"
        reference = f"P1-PROC-PILOT-{key.hex}" + (f":{deal_ref}" if deal_ref else "")
        filters = {"company": COMPANY, "po_no": reference, "docstatus": 1}
        if frappe.db.exists("Sales Order", filters):
            return snapshot(frappe.get_doc("Sales Order", one("Sales Order", filters)), item, True)
        frappe.get_doc(dict(doctype="Item", item_code=item, item_name=item, item_group="Raw Material",
                            stock_uom="Nos", is_stock_item=1, valuation_rate=10)).insert()
        buyer = frappe.get_doc(dict(doctype="Customer", customer_name=f"Demo Buyer {key.hex}",
                                     customer_type="Company", customer_group="Commercial",
                                     territory="United States")).insert()
        supplier = frappe.get_doc(dict(doctype="Supplier", supplier_name=f"Demo Supplier {key.hex}",
                                        supplier_group="Raw Material", supplier_type="Company")).insert()
        assert actual(item) == 0
        submit("Stock Entry", company=COMPANY, stock_entry_type="Material Receipt",
               items=[dict(item_code=item, qty=2, basic_rate=10, t_warehouse=WAREHOUSE)])
        opening = actual(item)
        assert opening == 2
        shortage = QTY - opening
        sale = submit("Sales Order", company=COMPANY, customer=buyer.name, po_no=reference,
                      transaction_date=TODAY, delivery_date=TODAY, reserve_stock=0,
                      items=[dict(item_code=item, qty=QTY, rate=100, warehouse=WAREHOUSE,
                                  delivery_date=TODAY, reserve_stock=0)])
        req = submit("Material Request", company=COMPANY, material_request_type="Purchase",
                     transaction_date=TODAY, schedule_date=TODAY,
                     items=[dict(item_code=item, qty=shortage, warehouse=WAREHOUSE, schedule_date=TODAY,
                                 sales_order=sale.name, sales_order_item=sale.items[0].name)])
        po = submit("Purchase Order", company=COMPANY, supplier=supplier.name,
                    transaction_date=TODAY, schedule_date=TODAY,
                    items=[dict(item_code=item, qty=shortage, rate=10, warehouse=WAREHOUSE,
                                schedule_date=TODAY, material_request=req.name,
                                material_request_item=req.items[0].name)])
        submit("Purchase Receipt", company=COMPANY, supplier=supplier.name, posting_date=TODAY,
               items=[dict(item_code=item, qty=shortage, rate=10, warehouse=WAREHOUSE,
                           purchase_order=po.name, purchase_order_item=po.items[0].name)])
        assert actual(item) == QTY
        # Simulate the documented reservation action on the submitted Sales Order.
        sale.items[0].db_set("reserve_stock", 1)
        sale.reload()
        sale.create_stock_reservation_entries(notify=False)
        result = snapshot(sale, item, False)
        frappe.db.commit()
        return result
    except Exception:
        frappe.db.rollback()
        raise
    finally:
        frappe.db.sql("SELECT RELEASE_LOCK(%s)", lock)


if __name__ == "__main__":
    if os.environ.get("P1_PROCUREMENT_PILOT") != "1":
        raise SystemExit("Set P1_PROCUREMENT_PILOT=1 for the disposable site")
    approval_json = os.environ.get("P1_PROCUREMENT_CRM_APPROVAL")
    deal_ref = None
    if approval_json:
        approval = json.loads(approval_json)
        if set(approval) != {"id", "deal_id", "items"} or approval["items"] != [
            {"item_code": "P1-PILOT-PROFILE", "quantity": "6"}
        ] or not re.fullmatch(r"[A-Za-z0-9_-]{1,60}", approval["deal_id"]):
            raise SystemExit("Only the synthetic CRM approval fixture can enter this pilot")
        key = UUID(approval["id"])
        deal_ref = approval["deal_id"]
    else:
        key = UUID(os.environ["P1_PROCUREMENT_RUN_ID"])
    os.chdir("sites")
    frappe.init(site="pilot.localhost", sites_path=".")
    frappe.connect()
    frappe.set_user("Administrator")
    try:
        print(json.dumps(run(key, deal_ref)))
    finally:
        frappe.destroy()
