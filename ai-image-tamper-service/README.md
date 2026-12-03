# CertiVerify OpenCV Image Tampering Analysis

Optional FastAPI service that runs lightweight forensic heuristics on uploaded JPEG/PNG evidence images. It is not a trained fraud classifier, cannot prove manipulation, and must not automatically reject/revoke a certificate.

## Install and run

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export IMAGE_TAMPER_API_KEY="use-a-long-random-secret"
uvicorn main:app --host 0.0.0.0 --port 8001
```

Configure the Node backend with:
- `IMAGE_TAMPER_AI_URL=http://127.0.0.1:8001`
- `IMAGE_TAMPER_API_KEY` set to the same secret.

## Backend endpoint

`POST /api/v1/tamper/analyze/:requestId/:documentId`

Requires a Bearer JWT for Admin or the HOD of the student's department. The backend loads the attachment from MongoDB, verifies its stored SHA-256 digest, and forwards image bytes to the private service. Only JPEG/PNG attachments are supported; PDF analysis is not implemented.

## Analysis cues

- Error Level Analysis (ELA) on a normalized JPEG recompression.
- Local noise-residual consistency.
- Local edge-density distribution.

The returned `risk_indicator` is a heuristic review indicator, not a calibrated probability or proof of fraud. Normal resizing, JPEG compression, screenshots, filters, camera processing, text-heavy scans and mixed image content can trigger cues. Always compare the original with institution-held records and review manually. The service limits uploads to 4 MB and 20 megapixels. It does not persist uploaded image bytes.
