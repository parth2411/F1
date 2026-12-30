#!/bin/sh
# Starts everything for local development. Ctrl+C stops the three app servers.
cd "$(dirname "$0")" || exit 1
docker compose up -d postgres || echo "Postgres did not start: sign-in and the assistant will not work."
trap 'kill 0' INT TERM EXIT
(cd backend && npm run dev) &
(cd frontend && npm run dev) &
(cd ai-service && ../.venv/bin/python -m uvicorn main:app --port 8002 --reload) &
wait
