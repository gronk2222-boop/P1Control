import os
from urllib.parse import quote

import httpx
from fastapi import HTTPException


class ERPNext:
    def __init__(self):
        try:
            self.url = os.environ["P1_ERPNEXT_URL"].rstrip("/")
            self.headers = {
                "X-Frappe-Site-Name": os.environ["P1_ERPNEXT_SITE"],
                "Authorization": "token " + os.environ["P1_ERPNEXT_TOKEN"],
            }
        except KeyError as exc:
            raise HTTPException(503, "ERPNext integration is not configured") from exc

    def request(self, method, path, **kwargs):
        try:
            return httpx.request(method, self.url + path, headers=self.headers,
                                 timeout=10, trust_env=False, **kwargs)
        except httpx.RequestError as exc:
            raise HTTPException(503, "ERPNext is temporarily unavailable") from exc

    def read_item(self, code):
        response = self.request("GET", "/api/resource/Item/" + quote(code, safe=""))
        if response.status_code == 404:
            return None
        return self.parse(response)

    @staticmethod
    def parse(response):
        if not response.is_success:
            raise HTTPException(502, "ERPNext rejected the operation")
        try:
            data = response.json()["data"]
            if not isinstance(data, dict):
                raise TypeError
            return data
        except (ValueError, KeyError, TypeError) as exc:
            raise HTTPException(502, "Invalid response from ERPNext") from exc

    def create_pilot_item(self, code, label):
        # The Item's natural key survives a lost HTTP acknowledgment or local rollback.
        item = self.read_item(code)
        if item is None:
            response = self.request("POST", "/api/resource/Item", json={
                "item_code": code, "item_name": label, "item_group": "All Item Groups",
                "stock_uom": "Nos", "is_stock_item": 0,
            })
            item = self.parse(response) if response.is_success else self.read_item(code)
            if item is None:
                self.parse(response)
        if item.get("item_code") != code or item.get("item_name") != label or item.get("is_stock_item") != 0:
            raise HTTPException(409, "ERPNext item conflicts with the original operation")
        return code
