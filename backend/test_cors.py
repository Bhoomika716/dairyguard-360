import os
import sys

os.environ["DAIRYGUARD_USE_LOCAL_DB"] = "1"
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_production_origin_options_preflight():
    """Verify that an OPTIONS preflight request from the live Vercel frontend is allowed."""
    response = client.options(
        "/api/dashboard",
        headers={
            "Origin": "https://dairyguard-360.vercel.app",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "content-type",
        }
    )
    assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
    assert response.headers.get("access-control-allow-origin") == "https://dairyguard-360.vercel.app"
    assert response.headers.get("access-control-allow-credentials") == "true"
    print("PASS: test_production_origin_options_preflight")

def test_production_origin_get_request():
    """Verify that a GET request from the live Vercel frontend includes CORS headers."""
    response = client.get(
        "/",
        headers={"Origin": "https://dairyguard-360.vercel.app"}
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "https://dairyguard-360.vercel.app"
    assert response.headers.get("access-control-allow-credentials") == "true"
    print("PASS: test_production_origin_get_request")

def test_localhost_origins_preserved():
    """Verify that local development origins remain allowed."""
    for origin in [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]:
        response = client.options(
            "/api/dashboard",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
            }
        )
        assert response.status_code == 200, f"Failed for origin {origin}"
        assert response.headers.get("access-control-allow-origin") == origin
    print("PASS: test_localhost_origins_preserved")

def test_vercel_preview_regex():
    """Verify that Vercel preview deployments over HTTPS are accepted."""
    preview_origin = "https://dairyguard-360-preview-git-fix.vercel.app"
    response = client.options(
        "/api/dashboard",
        headers={
            "Origin": preview_origin,
            "Access-Control-Request-Method": "GET",
        }
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == preview_origin
    print("PASS: test_vercel_preview_regex")

def test_unauthorized_origin_rejected():
    """Verify that arbitrary external origins are rejected with 400."""
    response = client.options(
        "/api/dashboard",
        headers={
            "Origin": "https://unauthorized-domain.com",
            "Access-Control-Request-Method": "GET",
        }
    )
    assert response.status_code == 400
    assert "Disallowed CORS origin" in response.text
    print("PASS: test_unauthorized_origin_rejected")

if __name__ == "__main__":
    test_production_origin_options_preflight()
    test_production_origin_get_request()
    test_localhost_origins_preserved()
    test_vercel_preview_regex()
    test_unauthorized_origin_rejected()
    print("\nALL CORS TESTS PASSED SUCCESSFULLY!")
