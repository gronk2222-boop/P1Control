"""HTTP acceptance checks using actual CRM login cookies and PostgreSQL."""
import json
import os
import sys
import uuid

import httpx

crm = os.environ["P1_CRM_URL"]
api = os.environ.get("P1_API_URL", "http://127.0.0.1:18091")
with open(sys.argv[1]) as file:
    accounts = json.load(file)


def require(response, status):
    if response.status_code != status:
        raise AssertionError(f"{response.request.method} {response.request.url.path}: "
                             f"expected {status}, received {response.status_code}")
    return response.json()


def sign_in(role):
    client = httpx.Client(timeout=25, trust_env=False, headers={"Origin": crm})
    assert client.get(crm + "/work?section=sales").status_code == 200
    user = require(client.post(crm + "/api/work/password-auth", json=accounts[role]), 200)
    assert user["member"]["role"] == role
    who = require(client.get(crm + "/api/work/foundation-session"), 200)
    assert who["role"] == role
    return client, who["id"]


require(httpx.get(api + "/records/" + str(uuid.uuid4())), 401)
with sign_in("director")[0] as director, sign_in("engineer")[0] as engineer:
    payload = {"label": "Synthetic window order"}
    forbidden = engineer.post(api + "/records", json=payload)
    require(forbidden, 403)
    record = require(director.post(api + "/records", json=payload), 201)
    path = "/records/" + record["id"]
    assert require(director.get(api + path), 200)["label"] == payload["label"]
    require(engineer.get(api + path), 404)
    if os.environ.get("P1_CHECK_ERP") == "1":
        key = {"Idempotency-Key": str(uuid.uuid4())}
        require(engineer.post(api + "/erp/items", json=payload, headers=key), 403)
        first = require(director.post(api + "/erp/items", json=payload, headers=key), 200)
        assert require(director.post(api + "/erp/items", json=payload, headers=key), 200) == first
        require(director.post(api + "/erp/items", json={"label": "Changed"}, headers=key), 409)
        record["erp_item_code"] = first["item_code"]
    print(json.dumps(record))
