from fastapi import APIRouter

router = APIRouter()


@router.get("/")
def list_volunteers():
    return {"volunteers": [], "consent_enforced": True}
