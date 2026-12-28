import json
import os
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException

from supabase import create_client


class Store:
    def __init__(self):
        self.local = not (
            os.getenv("SUPABASE_URL") or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        )
        self.root = Path("data/open-demo")
        if self.local:
            self.root.mkdir(parents=True, exist_ok=True)
            return
        self.db = create_client(
            os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        )
        self.bucket = self.db.storage.from_("recordings")

    def rows(self, table, owner, **filters):
        filters.update(owner=owner)
        if self.local:
            rows = [json.loads(p.read_text()) for p in self.root.glob(table + "*.json")]
            return sorted(
                [r for r in rows if all(r.get(k) == v for k, v in filters.items())],
                key=lambda r: r["created_at"],
                reverse=True,
            )
        columns = (
            "id,patient,created_at,status,reviewed,notes,setup,metrics:result->metrics"
            if table == "assessments" and "id" not in filters
            else "*"
        )
        records = []
        while True:
            page = (
                self.db.table(table)
                .select(columns)
                .match(filters)
                .order("created_at", desc=True)
                .order("id")
                .range(len(records), len(records) + 249)
                .execute()
                .data
            )
            records.extend(page)
            if len(page) < 250:
                return records

    def get(self, table, owner, id):
        rows = self.rows(table, owner, id=id)
        if not rows:
            raise HTTPException(404, "Record unavailable")
        return rows[0]

    def save(self, table, owner, fields, id=None):
        if not self.local:
            query = self.db.table(table)
            return (
                (
                    query.update(fields).match({"id": id, "owner": owner})
                    if id
                    else query.insert({**fields, "owner": owner})
                )
                .execute()
                .data[0]
            )
        row = (
            self.get(table, owner, id)
            if id
            else {
                "owner": owner,
                "id": str(uuid4()),
                "created_at": datetime.now(UTC).isoformat(),
            }
        )
        row.update(fields)
        path = self.root / (table + row["id"] + ".json")
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(row))
        tmp.replace(path)
        return row

    def video(self, owner, id, operation="read", data=None):
        path = owner + "/" + id
        if self.local:
            file = self.root / id
            if operation == "write":
                return file.write_bytes(data)
            if operation == "delete":
                return file.unlink(missing_ok=True)
            return file.read_bytes()
        if operation == "write":
            return self.bucket.upload(
                path, data, {"content-type": "application/octet-stream"}
            )
        if operation == "delete":
            return self.bucket.remove([path])
        return self.bucket.download(path)

    def remove(self, table, owner, id):
        if self.local:
            (self.root / (table + id + ".json")).unlink()
        else:
            self.db.table(table).delete().match({"owner": owner, "id": id}).execute()
