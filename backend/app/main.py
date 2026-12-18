from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes import sos, volunteers, shelters, ai_triage, auth

app = FastAPI(
    title="DisasterMesh AI Backend",
    description="Offline Emergency Intelligence & Rescue Coordination Network API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(sos.router, prefix="/api/sos", tags=["sos"])
app.include_router(volunteers.router, prefix="/api/volunteers", tags=["volunteers"])
app.include_router(shelters.router, prefix="/api/shelters", tags=["shelters"])
app.include_router(ai_triage.router, prefix="/api/ai", tags=["ai"])


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "DisasterMesh AI FastAPI",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
