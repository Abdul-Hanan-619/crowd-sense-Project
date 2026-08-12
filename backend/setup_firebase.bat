@echo off
REM Firebase Setup Script for CrowdSense

echo.
echo ============================================
echo Firebase Admin SDK Configuration
echo ============================================
echo.
echo 1. Go to: https://console.firebase.google.com
echo 2. Select project: "imsi-crowd-data"
echo 3. Click Settings (gear icon) > Project Settings
echo 4. Go to "Service Accounts" tab
echo 5. Click "Generate New Private Key"
echo 6. A JSON file will download
echo.
echo 7. COPY the downloaded JSON file
echo 8. PASTE it in this directory: %CD%
echo 9. RENAME it to: firebase_credentials.json
echo.
echo 10. Run this batch file again to test
echo.
echo ============================================
echo Current Status:
echo ============================================
echo.

if exist firebase_credentials.json (
    echo [OK] firebase_credentials.json FOUND
    echo Testing Firebase connection...
    .venv\Scripts\python -c "import firebase_admin; print('[OK] Firebase Admin SDK is ready!')"
) else (
    echo [ERROR] firebase_credentials.json NOT FOUND
    echo.
    echo ACTION REQUIRED:
    echo - Download your Firebase service account key (JSON file)
    echo - Save it in this directory as: firebase_credentials.json
    echo.
)

echo.
echo For more details, see: FIREBASE_ADMIN_SETUP.md
echo.
pause
