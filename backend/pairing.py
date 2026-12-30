"""Single-use WebRTC rendezvous. Service-only rows, no participant data."""

import hashlib
import os
import secrets
import time
from threading import RLock
from typing import Literal
from uuid import UUID

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, Field

lock = RLock()


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


class Signal(BaseModel):
    id: UUID
    action: Literal["claim", "status", "approve", "answer", "close"]
    secret: str = Field("", max_length=128)
    sdp: str = Field("", max_length=32000)


def ice():
    servers = []
    if url := os.getenv("STUN_URL"):
        servers.append({"urls": url})
    if url := os.getenv("TURN_URL"):
        import base64
        import hmac

        if key := os.getenv("TURN_SHARED_SECRET"):
            username = str(int(time.time()) + 3600) + ":" + secrets.token_hex(8)
            credential = base64.b64encode(
                hmac.digest(key.encode(), username.encode(), "sha1")
            ).decode()
            servers.append(dict(urls=url, username=username, credential=credential))
    return servers


def install_pairing(app, identity, store):
    @app.post("/camera/start")
    def start(owner=Depends(identity)):
        db = store()
        now = int(time.time())
        if not db.local:
            db.db.table("camera_links").delete().lt("expires", now).execute()
        links = db.rows("camera_links", owner)
        for item in links:
            if item["expires"] <= now:
                db.remove("camera_links", owner, item["id"])
        if sum(item["expires"] > now for item in links) >= 5:
            raise HTTPException(429, "Close an existing invitation or wait two minutes")
        token = secrets.token_urlsafe(32)
        row = db.save(
            "camera_links",
            owner,
            dict(invite=digest(token), expires=now + 120, approved=False),
        )
        return dict(id=row["id"], secret=token, ice=ice())

    def signal(body, owner=None):
        db = store()
        key = str(body.id)
        now = int(time.time())
        with lock:
            if db.local:
                row = next(
                    (x for x in db._local_table_rows("camera_links") if x["id"] == key),
                    None,
                )
            else:
                rows = (
                    db.db.table("camera_links").select("*").eq("id", key).execute().data
                )
                row = rows[0] if rows else None
            denied = HTTPException(410, "Pairing expired or disconnected")
            if not row or row["expires"] <= now:
                raise denied
            action = body.action
            if action == "claim" and owner is None:
                if row.get("guest") or not secrets.compare_digest(
                    row["invite"], digest(body.secret)
                ):
                    raise denied
                secret = secrets.token_urlsafe(32)
                changes = dict(
                    guest=digest(secret), code=f"{secrets.randbelow(1000000):06d}"
                )
                if db.local:
                    db.save("camera_links", row["owner"], changes, key)
                elif (
                    not db.db.table("camera_links")
                    .update(changes)
                    .eq("id", key)
                    .is_("guest", "null")
                    .execute()
                    .data
                ):
                    raise denied
                return dict(secret=secret, code=changes["code"])
            if owner is None:
                if not row.get("guest") or not secrets.compare_digest(
                    row["guest"], digest(body.secret)
                ):
                    raise denied
            elif owner != row["owner"]:
                raise denied
            if action == "close":
                db.remove("camera_links", row["owner"], key)
                return {"closed": True}
            if (
                action == "approve"
                and owner
                and row.get("guest")
                and not row["approved"]
                and body.sdp
            ):
                db.save(
                    "camera_links",
                    owner,
                    dict(approved=True, offer=body.sdp, expires=now + 1800),
                    key,
                )
            elif (
                action == "answer"
                and not owner
                and row["approved"]
                and not row.get("answer")
                and body.sdp
            ):
                db.save("camera_links", row["owner"], dict(answer=body.sdp), key)
            elif action != "status":
                raise denied
            return dict(
                code=row.get("code"),
                sdp=row.get("answer" if owner else "offer"),
                ice=ice()
                if not owner and row["approved"] and not row.get("answer")
                else [],
            )

    @app.post("/camera/host")
    def host(body: Signal, owner=Depends(identity)):
        return signal(body, owner)

    @app.post("/camera/guest")
    def guest(body: Signal, request: Request):
        if store().local:
            identity(request, "")
        return signal(body)
