# CertiVerify ML Fraud-Risk Service

This optional FastAPI service returns an advisory risk score for an issued certificate. It does **not** decide whether a certificate is authentic and must never automatically reject, revoke, or block a certificate.

## Train with reviewed data

Prepare a CSV with the feature columns below and a `label` column:
- `0`: institution-reviewed legitimate certificate
- `1`: confirmed fraudulent certificate

Feature columns: `name_length,enrollment_length,purpose_length,issue_age_days,attachment_count,pdf_count,image_count,total_attachment_bytes,has_hash,has_signature,enrollment_duplicate_count`

Use at least 50 reviewed records and at least 10 records per class. Do not treat unverified reports or synthetic examples as ground truth.

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python train.py --csv reviewed_certificates.csv
```

The training script prints a held-out classification report. Review precision/recall and false-positive rates with the institution before deployment. The bundled repository intentionally contains no fabricated trained model or sample fraud labels.

## Run

```bash
export FRAUD_AI_API_KEY="a-long-random-secret"
export FRAUD_MODEL_PATH="model/fraud_model.joblib"
uvicorn main:app --host 0.0.0.0 --port 8000
```

Set the same `FRAUD_AI_API_KEY` and `FRAUD_AI_URL` (for example, `http://127.0.0.1:8000`) in the Node backend environment.

- `GET /health`: service/model readiness.
- `POST /analyze`: authenticated internal model inference.

## Backend API

An Admin or same-department HOD can call:

`POST /api/v1/fraud/analyze/:certificateId`

Send the existing JWT as a Bearer token. The backend derives features from the immutable certificate snapshot, request and attachment metadata; callers cannot submit arbitrary model features.

A missing model returns HTTP 503. The score is an investigation aid only. Confirm all alerts manually using the authoritative institution record, SHA-256 integrity check, RSA signature verification and original documents. The model is not OCR or image-tampering analysis; that remains a separate later improvement.
