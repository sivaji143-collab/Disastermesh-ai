from fastapi import APIRouter
from app.schemas.sos import SosCreateSchema

router = APIRouter()


@router.get("/")
def list_sos_reports():
    return {"reports": [], "note": "Connect PostgreSQL + PostGIS via DATABASE_URL for persistent storage"}


@router.post("/")
def create_sos_report(payload: SosCreateSchema):
    return {"status": "CREATED", "id": str(payload.id), "hop_count": payload.hop_count}
