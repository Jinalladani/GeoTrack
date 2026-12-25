# GeoTrack Backend & Full-Stack Integration Guide

## 1. Prerequisites
- Python 3.10+
- PostgreSQL 14+ running on port 5432
- Node.js 18+

---

## 2. PostgreSQL Setup
1. Create database in PostgreSQL:
   ```sql
   CREATE DATABASE geotrack_db;
   ```
2. Execute the schema creation script:
   ```sql
   -- Run in pgAdmin or psql:
   \i 'Backend/schema.sql'
   ```

---

## 3. Backend Setup & Startup
1. Open PowerShell / Command Prompt and navigate to `Backend`:
   ```bash
   cd Backend
   ```
2. Create and activate a virtual environment (recommended):
   ```bash
   python -m venv venv
   .\venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Copy `.env.example` to `.env` and configure your database credentials & secret key:
   ```env
   DATABASE_URL=postgresql://postgres:your_db_password@localhost:5432/geotrack_db
   FLASK_ENV=development
   SECRET_KEY=change-me-to-a-strong-random-secret
   FRONTEND_URL=http://localhost:5173
   PORT=5000
   ```
5. Run migrations and optionally seed demo accounts:
   ```bash
   python run_migrations.py
   python seed_demo_users.py
   ```
6. Start the Flask server:
   ```bash
   python run.py
   ```
   *The API will start at: `http://127.0.0.1:5000`*

---

## 4. Frontend Setup & Startup
1. Open a new terminal and navigate to `frontend`:
   ```bash
   cd frontend
   ```
2. Install packages, copy `.env.example` to `.env`, and start the Vite dev server:
   ```bash
   npm install
   npm run dev
   ```
   *The Frontend will open at: `http://localhost:5173`*

---

## 5. Testing Full-Stack Data Flow
1. Open `http://localhost:5173/login` in your browser.
2. Sign in as **Super Admin** (`superadmin@geotrack.com` / `SuperAdmin@123`) or **Company Admin** (`admin@geotrack.com` / `Admin@123`) after running `seed_demo_users.py`.
3. Verify Projects, Boreholes, Soil Stratification, Samples, Field Permeability, and Borehole Log / RFI PDF previews.
