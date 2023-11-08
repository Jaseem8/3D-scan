import os
import time
import uuid
from pathlib import Path
from typing import Dict

import open3d as o3d
from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from models import (
    ExportFormat,
    JobResponse,
    JobStatus,
    ProcessingMetrics,
    ProcessingParams,
    ReconstructionMethod,
)
from processing import clean_point_cloud, estimate_normals, export_mesh, reconstruct_mesh

DATA_DIR = Path(os.getenv("DATA_DIR", Path(__file__).resolve().parent.parent / "outputs"))
UPLOAD_DIR = DATA_DIR / "uploads"
RESULT_DIR = DATA_DIR / "results"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
RESULT_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".ply", ".pcd"}

app = FastAPI(
    title="Scan-to-3D Reconstruction Studio API",
    version="1.0.0",
    description="Point-cloud cleaning, normal estimation, and 3D mesh reconstruction API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

jobs: Dict[str, JobResponse] = {}


def _run_pipeline(job_id: str, input_path: Path, params: ProcessingParams) -> None:
    job = jobs[job_id]
    job.status = JobStatus.PROCESSING
    start = time.perf_counter()

    try:
        pcd = o3d.io.read_point_cloud(str(input_path))
        cleaned, stats = clean_point_cloud(
            pcd,
            voxel_size=params.voxel_size,
            nb_neighbors=params.nb_neighbors,
            std_ratio=params.std_ratio,
        )
        cleaned = estimate_normals(cleaned, radius=params.normal_radius)

        mesh = reconstruct_mesh(
            cleaned,
            method=params.method,
            poisson_depth=params.poisson_depth,
        )

        out_base = RESULT_DIR / job_id
        out_file = export_mesh(mesh, out_base, params.export_format)
        elapsed = round(time.perf_counter() - start, 3)

        job.metrics = ProcessingMetrics(
            raw_points=stats["raw_points"],
            downsampled_points=stats["downsampled_points"],
            cleaned_points=stats["cleaned_points"],
            mesh_vertices=len(mesh.vertices),
            mesh_triangles=len(mesh.triangles),
            processing_time_sec=elapsed,
        )
        job.download_url = f"/api/jobs/{job_id}/download?format={params.export_format.value}"
        job.status = JobStatus.COMPLETED
        _ = out_file
    except Exception as exc:
        job.status = JobStatus.FAILED
        job.error = str(exc)


@app.get("/health")
def health_check() -> dict:
    return {"status": "ok"}


@app.post("/api/jobs", response_model=JobResponse, status_code=202)
async def create_job(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    voxel_size: float = Form(0.02),
    nb_neighbors: int = Form(20),
    std_ratio: float = Form(2.0),
    normal_radius: float = Form(0.05),
    method: ReconstructionMethod = Form(ReconstructionMethod.POISSON),
    poisson_depth: int = Form(8),
    export_format: ExportFormat = Form(ExportFormat.GLB),
) -> JobResponse:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    params = ProcessingParams(
        voxel_size=voxel_size,
        nb_neighbors=nb_neighbors,
        std_ratio=std_ratio,
        normal_radius=normal_radius,
        method=method,
        poisson_depth=poisson_depth,
        export_format=export_format,
    )

    job_id = str(uuid.uuid4())
    input_path = UPLOAD_DIR / f"{job_id}{ext}"
    content = await file.read()
    input_path.write_bytes(content)

    job = JobResponse(
        job_id=job_id,
        status=JobStatus.PENDING,
        filename=file.filename,
        params=params,
    )
    jobs[job_id] = job
    background_tasks.add_task(_run_pipeline, job_id, input_path, params)
    return job


@app.get("/api/jobs/{job_id}", response_model=JobResponse)
def get_job(job_id: str) -> JobResponse:
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    return job


@app.get("/api/jobs/{job_id}/download")
def download_result(job_id: str, format: ExportFormat = ExportFormat.GLB) -> FileResponse:
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    if job.status != JobStatus.COMPLETED:
        raise HTTPException(status_code=409, detail=f"Job is not completed (status={job.status.value}).")

    target = RESULT_DIR / f"{job_id}.{format.value}"
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"Result file for format '{format.value}' not found.")

    media_types = {
        ExportFormat.GLB: "model/gltf-binary",
        ExportFormat.PLY: "application/octet-stream",
        ExportFormat.OBJ: "text/plain",
    }
    stem = Path(job.filename).stem
    return FileResponse(
        path=str(target),
        media_type=media_types[format],
        filename=f"{stem}_reconstructed.{format.value}",
    )
