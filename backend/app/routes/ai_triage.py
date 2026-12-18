from fastapi import APIRouter
from pydantic import BaseModel
from app.ai.multilingual_nlp import run_multilingual_triage

router = APIRouter()


class AnalyzeRequest(BaseModel):
    message: str
    language: str = "en"
    has_gps: bool = False


@router.post("/analyze")
def analyze_sos(payload: AnalyzeRequest):
    return run_multilingual_triage(payload.message, payload.language, payload.has_gps)
