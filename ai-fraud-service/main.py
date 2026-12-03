import os
import hmac
import joblib
import numpy as np
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

MODEL_PATH = os.getenv("FRAUD_MODEL_PATH", "model/fraud_model.joblib")
API_KEY = os.getenv("FRAUD_AI_API_KEY", "")
FEATURES = [
    "name_length", "enrollment_length", "purpose_length", "issue_age_days",
    "attachment_count", "pdf_count", "image_count", "total_attachment_bytes",
    "has_hash", "has_signature", "enrollment_duplicate_count"
]

app = FastAPI(title="CertiVerify Advisory Fraud Analysis", version="1.0.0")
model = None

class FeaturePayload(BaseModel):
    name_length: float = Field(ge=0, le=300)
    enrollment_length: float = Field(ge=0, le=100)
    purpose_length: float = Field(ge=0, le=2000)
    issue_age_days: float = Field(ge=0, le=50000)
    attachment_count: float = Field(ge=0, le=100)
    pdf_count: float = Field(ge=0, le=100)
    image_count: float = Field(ge=0, le=100)
    total_attachment_bytes: float = Field(ge=0, le=100000000)
    has_hash: float = Field(ge=0, le=1)
    has_signature: float = Field(ge=0, le=1)
    enrollment_duplicate_count: float = Field(ge=0, le=1000)

class AnalyzeRequest(BaseModel):
    features: FeaturePayload

@app.on_event("startup")
def load_model():
    global model
    if os.path.exists(MODEL_PATH):
        model = joblib.load(MODEL_PATH)

def authorize(provided_key: str | None):
    if API_KEY and not hmac.compare_digest(provided_key or "", API_KEY):
        raise HTTPException(status_code=401, detail="Invalid service API key.")

@app.get("/health")
def health():
    return {"status": "ok", "model_loaded": model is not None}

@app.post("/analyze")
def analyze(payload: AnalyzeRequest, x_api_key: str | None = Header(default=None)):
    authorize(x_api_key)
    if model is None:
        raise HTTPException(status_code=503, detail="No trained model is available. Train and deploy the model before enabling analysis.")

    row = [[getattr(payload.features, key) for key in FEATURES]]
    probabilities = model.predict_proba(np.asarray(row, dtype=float))[0]
    classes = list(model.classes_)
    fraud_index = classes.index(1) if 1 in classes else (classes.index("1") if "1" in classes else None)
    if fraud_index is None:
        raise HTTPException(status_code=500, detail="The trained model does not contain a fraud label (1).")
    score = float(probabilities[fraud_index])
    level = "high" if score >= 0.75 else "medium" if score >= 0.40 else "low"
    return {
        "risk_score": round(score * 100, 2),
        "risk_level": level,
        "model": "RandomForestClassifier",
        "model_version": "1.0.0",
        "advisory_only": True
    }
