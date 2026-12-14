import hmac
import logging
import os

from flask import Flask, jsonify, make_response, request
from google.cloud import vision


MAX_IMAGE_BYTES = 8 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
ACCESS_TOKEN = os.environ.get("VISION_ACCESS_TOKEN", "")
ALLOWED_ORIGINS = {
    origin.strip()
    for origin in os.environ.get("ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
}

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_IMAGE_BYTES
logging.basicConfig(level=logging.INFO)


@app.after_request
def add_cors_headers(response):
    origin = request.headers.get("Origin", "")
    if origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
        response.headers["Access-Control-Max-Age"] = "600"
        response.headers["Vary"] = "Origin"
    return response


@app.get("/healthz")
def health_check():
    return jsonify({"ok": True})


@app.route("/recognize", methods=["POST", "OPTIONS"])
def recognize():
    if request.method == "OPTIONS":
        return make_response("", 204)

    if not ACCESS_TOKEN:
        app.logger.error("VISION_ACCESS_TOKEN is not configured.")
        return jsonify({"error": "Cloud OCR is not configured."}), 503

    supplied_token = request.headers.get("Authorization", "")
    expected_token = f"Bearer {ACCESS_TOKEN}"
    if not hmac.compare_digest(supplied_token, expected_token):
        return jsonify({"error": "Access denied. Check the private access token."}), 401

    content_type = request.mimetype or ""
    if content_type not in ALLOWED_IMAGE_TYPES:
        return jsonify({"error": "Choose a JPG, PNG, or WebP image."}), 415

    image_bytes = request.get_data(cache=False)
    if not image_bytes:
        return jsonify({"error": "The uploaded image is empty."}), 400
    if len(image_bytes) > MAX_IMAGE_BYTES:
        return jsonify({"error": "The image must be smaller than 8 MB."}), 413

    try:
        client = vision.ImageAnnotatorClient()
        image = vision.Image(content=image_bytes)
        response = client.document_text_detection(
            image=image,
            image_context=vision.ImageContext(language_hints=["en"]),
            timeout=30,
        )
    except Exception:
        app.logger.exception("Cloud Vision request failed.")
        return jsonify({"error": "Google Cloud Vision could not process this image."}), 502

    if response.error.message:
        app.logger.error("Cloud Vision API returned an error: %s", response.error.message)
        return jsonify({"error": "Google Cloud Vision could not process this image."}), 502

    text = response.full_text_annotation.text if response.full_text_annotation else ""
    return jsonify({"text": text})


@app.errorhandler(413)
def request_too_large(_error):
    return jsonify({"error": "The image must be smaller than 8 MB."}), 413
