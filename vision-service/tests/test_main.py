import os
import unittest
from unittest.mock import patch


os.environ["VISION_ACCESS_TOKEN"] = "test-token"
os.environ["ALLOWED_ORIGINS"] = "https://vedantwagh3005.github.io"

import main


class VisionEndpointTests(unittest.TestCase):
    def setUp(self):
        self.client = main.app.test_client()
        self.headers = {
            "Authorization": "Bearer test-token",
            "Content-Type": "image/png",
            "Origin": "https://vedantwagh3005.github.io",
        }

    def test_requires_access_token(self):
        response = self.client.post(
            "/recognize",
            data=b"image",
            content_type="image/png",
        )

        self.assertEqual(response.status_code, 401)

    def test_rejects_non_image_payload_types(self):
        response = self.client.post(
            "/recognize",
            data=b"image",
            headers={**self.headers, "Content-Type": "text/plain"},
        )

        self.assertEqual(response.status_code, 415)

    @patch("main.vision.ImageAnnotatorClient")
    def test_returns_detected_text_without_storing_image(self, vision_client):
        vision_client.return_value.document_text_detection.return_value = type(
            "VisionResponse",
            (),
            {
                "error": type("VisionError", (), {"message": ""})(),
                "full_text_annotation": type(
                    "TextAnnotation",
                    (),
                    {"text": "Exercise 2\n1. (A)\n2. (B)"},
                )(),
            },
        )()

        response = self.client.post(
            "/recognize",
            data=b"image-bytes",
            headers=self.headers,
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["text"], "Exercise 2\n1. (A)\n2. (B)")
        vision_client.return_value.document_text_detection.assert_called_once()

    def test_allows_cors_preflight_from_configured_origin(self):
        response = self.client.options("/recognize", headers={"Origin": self.headers["Origin"]})

        self.assertEqual(response.status_code, 204)
        self.assertEqual(
            response.headers["Access-Control-Allow-Origin"],
            self.headers["Origin"],
        )

    def test_does_not_allow_cors_from_unconfigured_origin(self):
        response = self.client.options(
            "/recognize",
            headers={"Origin": "https://not-the-app.example"},
        )

        self.assertNotIn("Access-Control-Allow-Origin", response.headers)


if __name__ == "__main__":
    unittest.main()
