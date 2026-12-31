@echo off
title LOST HORIZON - Local Server
echo.
echo ============================================
echo   LOST HORIZON: THE ISLAND OF SECRETS
echo   Starting local server on http://localhost:8000
echo ============================================
echo.
start "" http://localhost:8000
python -m http.server 8000
