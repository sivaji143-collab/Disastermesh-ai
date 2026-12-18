from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()


class LoginRequest(BaseModel):
    email: str
    password: str


@router.get("/roles")
def list_roles():
    return {"roles": ["CITIZEN", "VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"]}


@router.post("/login")
def login(payload: LoginRequest):
    return {"status": "USE_HASHED_USER_STORE", "email": payload.email}
