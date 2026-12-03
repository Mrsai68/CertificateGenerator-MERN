import base64
import binascii
import hmac
import os
from io import BytesIO

import cv2
import numpy as np
from fastapi import FastAPI, Header, HTTPException
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field

API_KEY = os.getenv("IMAGE_TAMPER_API_KEY", "")
MAX_BYTES = 4 * 1024 * 1024
MAX_PIXELS = 20_000_000
app = FastAPI(title="CertiVerify Image Forensics", version="1.0.0")

class AnalyzeRequest(BaseModel):
    image_base64: str = Field(min_length=1, max_length=5_600_000)
    content_type: str

def authorize(provided_key: str | None):
    if API_KEY and not hmac.compare_digest(provided_key or "", API_KEY):
        raise HTTPException(status_code=401, detail="Invalid service API key.")

def decode_image(encoded: str, content_type: str):
    if content_type not in ("image/jpeg", "image/png"):
        raise HTTPException(status_code=415, detail="Only JPEG and PNG images are supported.")
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=400, detail="Invalid base64 image data.")
    if not raw or len(raw) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Image is empty or exceeds 4 MB.")
    try:
        with Image.open(BytesIO(raw)) as image:
            image.verify()
        with Image.open(BytesIO(raw)) as image:
            if image.format not in ("JPEG", "PNG"):
                raise HTTPException(status_code=415, detail="Image bytes do not match JPEG or PNG.")
            if image.width * image.height > MAX_PIXELS:
                raise HTTPException(status_code=413, detail="Image dimensions exceed the 20 megapixel limit.")
            rgb = np.asarray(image.convert("RGB"))
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(status_code=400, detail="Image could not be safely decoded.")
    return raw, rgb

def forensic_signals(raw: bytes, rgb: np.ndarray):
    height, width = rgb.shape[:2]
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)

    # Error-level analysis: recompress a normalized copy and inspect localized residuals.
    ok, encoded = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    if not ok:
        raise HTTPException(status_code=422, detail="Could not prepare image for forensic analysis.")
    recompressed = cv2.imdecode(encoded, cv2.IMREAD_COLOR)
    original_float = bgr.astype(np.float32)
    recompressed_float = recompressed.astype(np.float32)
    ela = cv2.absdiff(original_float, recompressed_float)
    ela_gray = cv2.cvtColor(ela.astype(np.uint8), cv2.COLOR_BGR2GRAY)
    ela_mean = float(np.mean(ela_gray))
    ela_std = float(np.std(ela_gray))
    ela_p95 = float(np.percentile(ela_gray, 95))
    # Local variation is a cue only; uniform compression and high-detail images also affect it.
    ela_tiles = []
    tile = max(32, min(128, min(height, width) // 4))
    for y in range(0, height, tile):
        for x in range(0, width, tile):
            patch = ela_gray[y:min(y + tile, height), x:min(x + tile, width)]
            if patch.size >= 256:
                ela_tiles.append(float(np.mean(patch)))
    tile_spread = float(np.std(ela_tiles)) if len(ela_tiles) > 1 else 0.0

    # Noise-residual consistency: highlights regions with unusually different high-frequency energy.
    smooth = cv2.GaussianBlur(gray, (3, 3), 0)
    residual = cv2.absdiff(gray, smooth).astype(np.float32)
    block = max(16, min(64, min(height, width) // 8))
    energies = []
    for y in range(0, height, block):
        for x in range(0, width, block):
            patch = residual[y:min(y + block, height), x:min(x + block, width)]
            if patch.size >= 128:
                energies.append(float(np.mean(patch)))
    median_energy = float(np.median(energies)) if energies else 0.0
    if median_energy > 0 and len(energies) >= 4:
        noise_outlier_ratio = float(np.mean(np.asarray(energies) > median_energy * 2.5))
    else:
        noise_outlier_ratio = 0.0

    # Edge density distribution can reveal abrupt local differences, but is not proof of edits.
    edges = cv2.Canny(gray, 80, 160)
    edge_density = float(np.mean(edges > 0))
    edge_tiles = []
    for y in range(0, height, block):
        for x in range(0, width, block):
            patch = edges[y:min(y + block, height), x:min(x + block, width)]
            if patch.size >= 128:
                edge_tiles.append(float(np.mean(patch > 0)))
    edge_spread = float(np.std(edge_tiles)) if len(edge_tiles) > 1 else 0.0

    # Conservative heuristic indicator, deliberately not calibrated as a fraud probability.
    cues = []
    if tile_spread > 8.0:
        cues.append("uneven_recompression_residuals")
    if noise_outlier_ratio > 0.25:
        cues.append("localized_noise_residual_outliers")
    if edge_spread > 0.12:
        cues.append("uneven_local_edge_density")
    score = min(100.0, (min(tile_spread / 16.0, 1.0) * 40.0)
                + (min(noise_outlier_ratio / 0.5, 1.0) * 35.0)
                + (min(edge_spread / 0.24, 1.0) * 25.0))
    level = "review" if score >= 55 else "caution" if score >= 30 else "no_strong_signal"
    return {
        "risk_indicator": round(score, 1),
        "indicator_level": level,
        "signals": cues,
        "measurements": {
            "ela_mean": round(ela_mean, 3),
            "ela_std": round(ela_std, 3),
            "ela_p95": round(ela_p95, 3),
            "ela_tile_spread": round(tile_spread, 3),
            "noise_outlier_ratio": round(noise_outlier_ratio, 4),
            "edge_density": round(edge_density, 4),
            "edge_tile_spread": round(edge_spread, 4)
        },
        "image": {"width": width, "height": height},
        "method": ["error_level_analysis", "noise_residual_consistency", "local_edge_distribution"],
        "advisory_only": True,
        "interpretation": "Heuristic forensic cues only, not a trained classifier or calibrated probability of fraud."
    }

@app.get("/health")
def health():
    return {"status": "ok", "engine": "opencv", "version": cv2.__version__}

@app.post("/analyze")
def analyze(payload: AnalyzeRequest, x_api_key: str | None = Header(default=None)):
    authorize(x_api_key)
    raw, rgb = decode_image(payload.image_base64, payload.content_type)
    return forensic_signals(raw, rgb)
