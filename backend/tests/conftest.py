"""Test configuration.

Settings are read when ``app`` is first imported, so the environment is set here, before any app import:
  * a throwaway SQLite database and model file in a temp folder (the real ``data/`` folder is never touched);
  * a smaller synthetic world (150 accounts) so the one-off build stays fast;
  * lite mode, so no embedding model is downloaded.
The ``client`` fixture builds that world once per test session through the normal API start-up.
"""

import os
import tempfile
from pathlib import Path

import pytest

_TMP = Path(tempfile.mkdtemp(prefix="constella-test-"))
os.environ.setdefault("CONSTELLA_DATABASE_URL", f"sqlite:///{_TMP / 'test.db'}")
os.environ.setdefault("CONSTELLA_MODEL_PATH", str(_TMP / "model.joblib"))
os.environ.setdefault("CONSTELLA_N_ACCOUNTS", "150")
os.environ.setdefault("CONSTELLA_LITE", "true")
os.environ.setdefault("CONSTELLA_RATE_LIMIT_PER_MIN", "100000")


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    import app.main as main

    # lite mode pre-warms pages by calling its own port over HTTP; the test client opens no port, so skip it
    main._prewarm = lambda: None
    app = main.app

    with TestClient(app) as c:  # runs the lifespan: builds the synthetic world into the temp database
        yield c


@pytest.fixture(scope="session")
def login(client):
    tokens: dict[str, str] = {}

    def _headers(persona: str) -> dict[str, str]:
        if persona not in tokens:
            r = client.post("/api/auth/login", json={"persona": persona})
            assert r.status_code == 200, r.text
            tokens[persona] = r.json()["token"]
        return {"Authorization": f"Bearer {tokens[persona]}"}

    return _headers
