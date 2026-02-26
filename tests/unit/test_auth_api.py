from __future__ import annotations

from fastapi.testclient import TestClient


def test_auth_register_login_refresh_smoke():
    # Import the API router and build a minimal FastAPI app for tests
    from fastapi import FastAPI
    from src.api.routes import api_router

    app = FastAPI()
    app.include_router(api_router)
    client = TestClient(app)

    # Register
    r = client.post(
        "/api/v1/auth/register",
        json={
            "username": "test_user",
            "email": "test_user@example.com",
            "password": "SecurePass123",
            "full_name": "Test User",
        },
    )
    assert r.status_code in (201, 409)

    # Login
    r = client.post(
        "/api/v1/auth/login",
        data={"username": "test_user", "password": "SecurePass123"},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert "access_token" in data
    assert "refresh_token" in data

    # /users/me
    r = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {data['access_token']}"},
    )
    assert r.status_code == 200, r.text

    # Refresh
    r = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": data["refresh_token"]},
    )
    assert r.status_code == 200, r.text
    data2 = r.json()
    assert "access_token" in data2
    assert "refresh_token" in data2
