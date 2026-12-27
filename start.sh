#!/usr/bin/env bash
# Single-process production/local launcher for Linux, macOS, Docker and Render.
# - initializes tables idempotently
# - ensures the 21 tempered glass boxes exist without touching stock
# - bootstraps the first admin when ADMIN_USERNAME/ADMIN_PASSWORD are set
# - starts FastAPI (which also serves the built React app from frontend/dist)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR/backend"

python -m app.init_db
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
