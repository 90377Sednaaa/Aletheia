"""FastAPI application factory: CORS, routers, table creation, admin seeding."""

import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select

from app.api import assessments, auth, evidence, findings, misc, reports, settings_llm, targets, users
from app.config import settings
from app.core.security import hash_password
from app.database import Base, SessionLocal, engine, ensure_sqlite_columns, ensure_sqlite_indexes
from app.models import Role, User  # noqa: F401  (import registers all models)

logger = logging.getLogger("platform")


DEFAULT_DEV_USERS: list[tuple[str, str, Role, str]] = [
    ("assessor1@example.com", "Assessor 1", Role.assessor, "assessor123"),
    ("assessor2@example.com", "Assessor 2", Role.assessor, "assessor123"),
    ("assessor3@example.com", "Assessor 3", Role.assessor, "assessor123"),
    ("assessor4@example.com", "Assessor 4", Role.assessor, "assessor123"),
    ("viewer1@example.com", "Viewer 1", Role.viewer, "viewer123"),
]


def seed_admin() -> None:
    """Idempotently seed the bootstrap admin and ready-to-use dev accounts."""
    with SessionLocal() as db:
        existing_emails = set(db.scalars(select(User.email)))
        added = 0
        if settings.admin_email not in existing_emails:
            db.add(
                User(
                    email=settings.admin_email,
                    full_name=settings.admin_name,
                    role=Role.admin,
                    hashed_password=hash_password(settings.admin_password),
                )
            )
            added += 1
            logger.warning(
                "Seeded bootstrap admin %s with a default password - change it via the users API.",
                settings.admin_email,
            )
        for email, full_name, role, password in DEFAULT_DEV_USERS:
            if email not in existing_emails:
                db.add(
                    User(
                        email=email,
                        full_name=full_name,
                        role=role,
                        hashed_password=hash_password(password),
                    )
                )
                added += 1
        if added:
            db.commit()


def create_app() -> FastAPI:
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns()
    ensure_sqlite_indexes()
    seed_admin()
    # Seeded once here, not on every settings GET (a viewer read must not write).
    settings_llm.ensure_task_configs()

    app = FastAPI(
        title="AI-Assisted Security Assessment Platform",
        version="0.1.0",
        description="Final project - combines existing security tools with AI analysis, "
        "keeping a human assessor in charge of confirmed findings.",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        # A header is invisible to a cross-origin caller unless it is exposed
        # (proposal 06: the findings total is sent as X-Total-Count).
        expose_headers=["X-Total-Count"],
    )
    app.include_router(misc.router)
    app.include_router(auth.router, prefix="/api")
    app.include_router(users.router, prefix="/api")
    app.include_router(targets.router, prefix="/api")
    app.include_router(assessments.router, prefix="/api")
    app.include_router(findings.router, prefix="/api")
    app.include_router(evidence.router, prefix="/api")  # M4 T4.2 (steward: merge as routine)
    app.include_router(settings_llm.router, prefix="/api")  # M2 T2.2 (steward: merge as routine)
    app.include_router(reports.router, prefix="/api")  # M4 T4.4 (steward: merge as routine)

    _mount_spa(app)
    return app


def _mount_spa(app: FastAPI) -> None:
    """Serve the built React SPA when STATIC_DIR is configured (e.g. Docker / HF Spaces)."""
    if not settings.static_dir:
        return
    static_root = Path(settings.static_dir).resolve()
    index_file = static_root / "index.html"
    if not index_file.is_file():
        logger.warning("STATIC_DIR=%s does not contain index.html; skipping SPA mount.", static_root)
        return

    assets_dir = static_root / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="spa-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path in ("api", "health", "docs", "redoc", "openapi.json"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (static_root / full_path).resolve()
        if full_path and candidate.is_file() and static_root in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(index_file)


app = create_app()
