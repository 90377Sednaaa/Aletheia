"""Misc routes: health check and admin database maintenance."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.evidence import unlink_evidence_file
from app.api.reports import unlink_report_file
from app.core.deps import require_role
from app.database import get_db
from app.models import AIOutput, Assessment, AssessmentStatus, Evidence, Finding, Job, Report, Role, Target, User

router = APIRouter(tags=["misc"])


class ClearDatabaseOut(BaseModel):
    targets: int
    assessments: int
    jobs: int
    findings: int
    evidence: int
    reports: int
    ai_outputs: int


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "security-platform-api"}


@router.post("/api/settings/database/clear", response_model=ClearDatabaseOut)
def clear_database(
    _: User = Depends(require_role(Role.admin)),
    db: Session = Depends(get_db),
) -> ClearDatabaseOut:
    """Clear all operational scan data while preserving user accounts and LLM settings."""
    running = db.scalar(
        select(Assessment.id).where(Assessment.status == AssessmentStatus.running).limit(1)
    )
    if running is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Assessment #{running} is currently running. Cancel or wait for it to finish before clearing the database.",
        )

    evidence_paths = list(db.scalars(select(Evidence.file_path)))
    report_paths = list(db.scalars(select(Report.file_path)))

    evidence_count = db.execute(delete(Evidence)).rowcount or 0
    findings_count = db.execute(delete(Finding)).rowcount or 0
    reports_count = db.execute(delete(Report)).rowcount or 0
    ai_outputs_count = db.execute(delete(AIOutput)).rowcount or 0
    jobs_count = db.execute(delete(Job)).rowcount or 0
    assessments_count = db.execute(delete(Assessment)).rowcount or 0
    targets_count = db.execute(delete(Target)).rowcount or 0
    db.commit()

    for path in evidence_paths:
        unlink_evidence_file(path)
    for path in report_paths:
        unlink_report_file(path)

    return ClearDatabaseOut(
        targets=targets_count,
        assessments=assessments_count,
        jobs=jobs_count,
        findings=findings_count,
        evidence=evidence_count,
        reports=reports_count,
        ai_outputs=ai_outputs_count,
    )
