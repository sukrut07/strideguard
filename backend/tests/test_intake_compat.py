from unittest.mock import Mock

import pytest
from postgrest.exceptions import APIError

from backend.store import Store, _patient_row


def test_legacy_patient_intake():
    store = object.__new__(Store)
    store.local = False
    store.db = Mock()
    table = store.db.table.return_value
    insert = table.insert
    failure = APIError(dict(code="PGRST204", message="Missing profile column"))
    insert.side_effect = lambda row: Mock(execute=Mock(side_effect=failure) if "profile" in row
                                          else Mock(return_value=Mock(data=[row])))
    fields = dict(label="Fixture", history="α\nβ", profile={"age": 42})
    saved = store.save("patients", "owner", fields)
    assert saved == dict(fields, owner="owner")
    assert _patient_row(dict(insert.call_args.args[0], profile=None)) == saved
    assert _patient_row(dict(history="plain")) == dict(history="plain")
    failure.code = "42501"
    with pytest.raises(APIError):
        store.save("patients", "owner", fields)
    assert insert.call_count == 3


@pytest.mark.parametrize("code", ["PGRST204", "42703"])
def test_pre_005_assessment_and_identity_compatibility(monkeypatch, code):
    from fastapi.testclient import TestClient

    from backend import main

    store = object.__new__(Store)
    store.local = False
    store.db = Mock()

    missing_diag = APIError(
        dict(code=code, message="Could not find the 'diagnosis' column of 'assessments'")
    )
    missing_tbl = APIError(
        dict(code="PGRST205", message="Could not find the table 'public.workspace_roles'")
    )

    def table_side_effect(name):
        tbl = Mock()
        if name == "assessments":
            def select_fn(cols):
                chain = Mock()
                for attr in ("match", "order", "range"):
                    setattr(chain, attr, Mock(return_value=chain))
                if "diagnosis" in cols:
                    chain.execute.side_effect = missing_diag
                else:
                    chain.execute.return_value = Mock(
                        data=[{"id": "a1", "patient": "p1", "created_at": "2026-01-01T00:00:00Z"}]
                    )
                return chain

            tbl.select.side_effect = select_fn
        elif name in {"workspace_roles", "report_grants", "movement_logs"}:
            chain = Mock()
            for attr in ("select", "insert", "match", "order", "range", "eq"):
                setattr(chain, attr, Mock(return_value=chain))
            chain.execute.side_effect = missing_tbl
            return chain
        elif name == "clinicians":
            chain = Mock()
            for attr in ("select", "eq", "limit"):
                setattr(chain, attr, Mock(return_value=chain))
            chain.execute.return_value = Mock(data=[{"role": "clinician"}])
            return chain
        return tbl

    store.db.table.side_effect = table_side_effect
    rows = store.rows("assessments", "owner-1")
    assert len(rows) == 1 and rows[0]["id"] == "a1"

    monkeypatch.setattr(main, "store", lambda: store)
    store.db.auth.get_user.return_value = Mock(
        user=Mock(id="owner-1", email_confirmed_at="2026-01-01", app_metadata={})
    )
    with TestClient(main.app) as c:
        headers = {"Authorization": "Bearer test-jwt"}
        ident = c.get("/identity", headers=headers)
        assert ident.status_code == 200
        assert ident.json() == {"clinical": True, "research": False, "roles": []}
        inbox = c.get("/inbox", headers=headers)
        assert inbox.status_code == 200
        assert inbox.json() == {"id": "owner-1", "items": []}
        post_role = c.post("/identity", headers=headers, json={"role": "personal"})
        assert post_role.status_code == 503
