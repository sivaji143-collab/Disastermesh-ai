# DisasterMesh AI — Installation Guide

## 1. Web Dashboard & Full-Stack Server (Port 3000)
```bash
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:3000`. On first run, open **Sign In -> Claim Coordinator** to claim the initial Rescue Coordinator or Admin account (or set `ADMIN_PASSCODE` in `.env` / Secrets).

## 2. Python FastAPI & PostgreSQL/PostGIS Stack
```bash
docker compose up -d postgres
cd backend
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

## 3. React Native Android Mobile App
```bash
cd mobile
npm install
npx react-native run-android
```
Ensure Bluetooth, Wi-Fi, Location, and Google Play Services are enabled on physical Android devices for Nearby Connections testing.
