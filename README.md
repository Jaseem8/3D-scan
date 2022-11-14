# Scan-to-3D Reconstruction Studio

A production-ready full-stack web application for point-cloud cleaning, normal estimation, and 3D surface mesh reconstruction.

## Architecture
- **Backend (`backend/`)**: FastAPI + Open3D + Trimesh
  - Voxel downsampling & statistical outlier removal (`processing/cleaning.py`)
  - Normal estimation & consistent tangent-plane orientation
  - Poisson & Ball Pivoting surface reconstruction (`processing/reconstruction.py`)
  - Export to `.glb`, `.ply`, and `.obj`
- **Frontend (`frontend/`)**: React + TypeScript + Vite + Three.js
  - Drag-and-drop `.ply` / `.pcd` upload
  - Interactive Three.js viewer with `OrbitControls`, before/after/overlay modes, wireframe, point size, and lighting controls
  - Real-time job polling and metrics dashboard

## Quick Start (Docker)
```bash
docker compose up --build
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8000/docs`

## Local Development
### Backend
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```
### Frontend
```bash
cd frontend
npm install
npm run dev
```
