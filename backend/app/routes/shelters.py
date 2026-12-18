from fastapi import APIRouter

router = APIRouter()


@router.get("/")
def list_shelters():
    return {"shelters": [], "resources": []}
