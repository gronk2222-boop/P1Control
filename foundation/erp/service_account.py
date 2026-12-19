"""Provision the Item adapter account on a disposable site; stdout is a secret."""
import os
import secrets

import frappe

os.chdir("sites")
frappe.init(site="pilot.localhost", sites_path=".")
frappe.connect()
frappe.set_user("Administrator")
try:
    email = "p1-pilot-adapter@example.invalid"
    if frappe.db.exists("User", email):
        user = frappe.get_doc("User", email)
    else:
        user = frappe.get_doc({
            "doctype": "User", "email": email, "first_name": "P1 Pilot Adapter",
            "send_welcome_email": 0, "roles": [{"role": "Item Manager"}],
        }).insert()
    user.api_key = user.api_key or secrets.token_hex(12)
    secret = secrets.token_hex(24)
    user.api_secret = secret
    user.save()
    frappe.db.commit()
    print(f"{user.api_key}:{secret}")
finally:
    frappe.destroy()
