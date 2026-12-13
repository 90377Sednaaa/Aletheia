"""Tests for default dev account seeding (1 admin, 4 assessors, 1 viewer)
and admin-to-assessor handoff for assessments and findings."""

from app.database import SessionLocal
from app.main import seed_admin
from app.models import Assessment, AssessmentStatus, Finding, FindingStatus, Severity


def _login(client, email: str, password: str) -> dict[str, str]:
    resp = client.post("/api/auth/login", data={"username": email, "password": password})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_default_dev_accounts_seeded_idempotently(client, auth):
    # Calling seed_admin again must be a no-op
    seed_admin()

    resp = client.get("/api/users", headers=auth)
    assert resp.status_code == 200
    users_by_email = {u["email"]: u for u in resp.json()}

    assert users_by_email["admin@example.com"]["role"] == "admin"
    for i in range(1, 5):
        email = f"assessor{i}@example.com"
        assert email in users_by_email
        assert users_by_email[email]["role"] == "assessor"
        # Verify each seeded assessor can log in
        _login(client, email, "assessor123")

    assert users_by_email["viewer1@example.com"]["role"] == "viewer"
    _login(client, "viewer1@example.com", "viewer123")


def test_assessment_handoff_and_assigned_to_me_filter(client, auth, passive_target):
    users = {u["email"]: u for u in client.get("/api/users", headers=auth).json()}
    assessor1 = users["assessor1@example.com"]
    viewer = users["viewer1@example.com"]
    assessor1_headers = _login(client, "assessor1@example.com", "assessor123")

    with SessionLocal() as db:
        assessment = Assessment(
            target_id=passive_target["id"],
            status=AssessmentStatus.completed,
            categories=["Security configuration & HTTPS"],
        )
        db.add(assessment)
        db.commit()
        db.refresh(assessment)
        assessment_id = assessment.id

    # Non-admin cannot assign
    resp = client.patch(
        f"/api/assessments/{assessment_id}/assign",
        json={"assigned_to_id": assessor1["id"]},
        headers=assessor1_headers,
    )
    assert resp.status_code == 403

    # Admin cannot assign to a viewer
    resp = client.patch(
        f"/api/assessments/{assessment_id}/assign",
        json={"assigned_to_id": viewer["id"]},
        headers=auth,
    )
    assert resp.status_code == 400

    # Admin assigns to assessor1
    resp = client.patch(
        f"/api/assessments/{assessment_id}/assign",
        json={"assigned_to_id": assessor1["id"]},
        headers=auth,
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["assigned_to_id"] == assessor1["id"]
    assert body["assigned_to_name"] == "Assessor 1"

    # Assessor1 sees it in assigned_to_me=true
    mine = client.get("/api/assessments?assigned_to_me=true", headers=assessor1_headers).json()
    assert any(a["id"] == assessment_id for a in mine)

    # Admin unassigns
    resp = client.patch(
        f"/api/assessments/{assessment_id}/assign",
        json={"assigned_to_id": None},
        headers=auth,
    )
    assert resp.status_code == 200
    assert resp.json()["assigned_to_id"] is None
    assert resp.json()["assigned_to_name"] is None


def test_finding_handoff_and_assigned_to_me_filter(client, auth, passive_target):
    users = {u["email"]: u for u in client.get("/api/users", headers=auth).json()}
    assessor2 = users["assessor2@example.com"]
    viewer = users["viewer1@example.com"]
    assessor2_headers = _login(client, "assessor2@example.com", "assessor123")

    with SessionLocal() as db:
        assessment = Assessment(
            target_id=passive_target["id"],
            status=AssessmentStatus.completed,
            categories=["Security configuration & HTTPS"],
        )
        db.add(assessment)
        db.flush()
        finding = Finding(
            assessment_id=assessment.id,
            category="Security configuration & HTTPS",
            title="Missing HSTS header",
            severity=Severity.medium,
            status=FindingStatus.ai_candidate,
        )
        db.add(finding)
        db.commit()
        db.refresh(finding)
        assessment_id = assessment.id
        finding_id = finding.id

    # Non-admin cannot assign
    resp = client.patch(
        f"/api/findings/{finding_id}/assign",
        json={"assigned_to_id": assessor2["id"]},
        headers=assessor2_headers,
    )
    assert resp.status_code == 403

    # Admin cannot assign to viewer
    resp = client.patch(
        f"/api/findings/{finding_id}/assign",
        json={"assigned_to_id": viewer["id"]},
        headers=auth,
    )
    assert resp.status_code == 400

    # Admin assigns to assessor2
    resp = client.patch(
        f"/api/findings/{finding_id}/assign",
        json={"assigned_to_id": assessor2["id"]},
        headers=auth,
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["assigned_to_id"] == assessor2["id"]
    assert body["assigned_to_name"] == "Assessor 2"

    # Assessor2 sees it in assigned_to_me=true
    mine = client.get("/api/findings?assigned_to_me=true", headers=assessor2_headers)
    assert mine.status_code == 200
    assert any(f["id"] == finding_id for f in mine.json())
    assert int(mine.headers["X-Total-Count"]) >= 1

    # Admin cascades assessment handoff to all findings in the run
    assessor3 = users["assessor3@example.com"]
    cascade = client.patch(
        f"/api/assessments/{assessment_id}/assign",
        json={"assigned_to_id": assessor3["id"], "include_findings": True},
        headers=auth,
    )
    assert cascade.status_code == 200, cascade.text
    finding_after = client.get(f"/api/findings/{finding_id}", headers=auth).json()
    assert finding_after["assigned_to_id"] == assessor3["id"]
    assert finding_after["assigned_to_name"] == "Assessor 3"

    # Admin unassigns
    resp = client.patch(
        f"/api/findings/{finding_id}/assign",
        json={"assigned_to_id": None},
        headers=auth,
    )
    assert resp.status_code == 200
    assert resp.json()["assigned_to_id"] is None
    assert resp.json()["assigned_to_name"] is None


def test_clear_database_preserves_accounts_and_blocks_non_admin(client, auth, passive_target):
    assessor_headers = _login(client, "assessor1@example.com", "assessor123")
    viewer_headers = _login(client, "viewer1@example.com", "viewer123")

    # Non-admins cannot clear the database
    assert client.post("/api/settings/database/clear", headers=assessor_headers).status_code == 403
    assert client.post("/api/settings/database/clear", headers=viewer_headers).status_code == 403

    with SessionLocal() as db:
        running = Assessment(
            target_id=passive_target["id"],
            status=AssessmentStatus.running,
            categories=["Security configuration & HTTPS"],
        )
        db.add(running)
        db.commit()
        running_id = running.id

    # Cannot clear while an assessment is running
    assert client.post("/api/settings/database/clear", headers=auth).status_code == 409

    # Mark completed and add a finding
    with SessionLocal() as db:
        assessment = db.get(Assessment, running_id)
        assert assessment is not None
        assessment.status = AssessmentStatus.completed
        db.add(
            Finding(
                assessment_id=running_id,
                category="Security configuration & HTTPS",
                title="Test finding to clear",
                severity=Severity.low,
                status=FindingStatus.ai_candidate,
            )
        )
        db.commit()

    users_before = {u["email"] for u in client.get("/api/users", headers=auth).json()}

    resp = client.post("/api/settings/database/clear", headers=auth)
    assert resp.status_code == 200, resp.text
    counts = resp.json()
    assert counts["targets"] >= 1
    assert counts["assessments"] >= 1
    assert counts["findings"] >= 1

    # Operational data is gone
    assert client.get("/api/targets", headers=auth).json() == []
    assert client.get("/api/assessments", headers=auth).json() == []
    assert client.get("/api/findings", headers=auth).json() == []

    # All user accounts remain intact
    users_after = {u["email"] for u in client.get("/api/users", headers=auth).json()}
    assert users_after == users_before
    assert "admin@example.com" in users_after
    assert "assessor1@example.com" in users_after
    assert "viewer1@example.com" in users_after


def test_admin_can_delete_user_but_not_self(client, auth):
    me = client.get("/api/auth/me", headers=auth).json()
    assert client.delete(f"/api/users/{me['id']}", headers=auth).status_code == 400

    created = client.post(
        "/api/users",
        json={
            "email": "temp-assessor@example.com",
            "full_name": "Temp Assessor",
            "role": "assessor",
            "password": "password123",
        },
        headers=auth,
    )
    assert created.status_code == 201
    user_id = created.json()["id"]

    assessor_headers = _login(client, "assessor1@example.com", "assessor123")
    assert client.delete(f"/api/users/{user_id}", headers=assessor_headers).status_code == 403

    assert client.delete(f"/api/users/{user_id}", headers=auth).status_code == 204
    emails = {u["email"] for u in client.get("/api/users", headers=auth).json()}
    assert "temp-assessor@example.com" not in emails
