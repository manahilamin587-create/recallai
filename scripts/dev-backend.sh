#!/usr/bin/env bash
# Starts the RecallAI backend on port 3000. Leave this window open.
cd "$(dirname "$0")/../backend" || exit 1
source venv/Scripts/activate
uvicorn app.main:app --reload --port 3000
