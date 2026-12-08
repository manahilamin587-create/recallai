#!/usr/bin/env bash
# Starts the RecallAI website on port 6173. Leave this window open.
cd "$(dirname "$0")/../frontend" || exit 1
npm run dev
