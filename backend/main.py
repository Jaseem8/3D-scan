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
    IcpResponse,
    JobResponse,
    JobStatus,
    ProcessingMetrics,
    ProcessingParams,
    ReconstructionMethod,
    ScanInspection,
)
from processing import (
    clean_point_cloud,
    estimate_normals,
    export_mesh,
    inspect_point_cloud,
    normalize_point_cloud,
    reconstruct_mesh,
    register_icp,
)
from samples import SAMPLE_CATALOG, SampleDataset, ensure_samples_generated

DATA_DIR = Path(os.getenv("DATA_DIR", Path(__file__).resolve().parent.parent / "outputs"))
UPLOAD_DIR = DATA_DIR / "uploads"
RESULT_DIR = DATA_DIR / "results"
SAMPLES_DIR = DATA_DIR / "samples"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
RESULT_DIR.mkdir(parents=True, exist_ok=True)
SAMPLE_PATHS = ensure_samples_generated(SAMPLES_DIR)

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
        inspection_data = inspect_point_cloud(pcd)
        job.inspection = ScanInspection(**inspection_data)

        cleaned, stats = clean_point_cloud(
            pcd,
            voxel_size=params.voxel_size,
            nb_neighbors=params.nb_neighbors,
            std_ratio=params.std_ratio,
        )
        cleaned = estimate_normals(cleaned, radius=params.normal_radius)

        cleaned_path = RESULT_DIR / f"{job_id}_cleaned.ply"
        o3d.io.write_point_cloud(str(cleaned_path), cleaned)

        mesh = reconstruct_mesh(
            cleaned,
            method=params.method,
            poisson_depth=params.poisson_depth,
            alpha=params.alpha,
            smooth_iterations=params.smooth_iterations,
            decimate_target_triangles=params.decimate_target_triangles,
        )

        out_base = RESULT_DIR / job_id
        for fmt in ExportFormat:
            export_mesh(mesh, out_base, fmt)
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
        job.cleaned_url = f"/api/jobs/{job_id}/cleaned"
        job.status = JobStatus.COMPLETED
    except Exception as exc:
        job.status = JobStatus.FAILED
        job.error = str(exc)


@app.get("/health")
def health_check() -> dict:
    return {"status": "ok"}


@app.get("/api/samples", response_model=list[SampleDataset])
def list_samples() -> list[SampleDataset]:
    return SAMPLE_CATALOG


@app.get("/api/samples/{sample_id}/file")
def get_sample_file(sample_id: str) -> FileResponse:
    path = SAMPLE_PATHS.get(sample_id)
    if not path or not path.exists():
        raise HTTPException(status_code=404, detail="Sample dataset not found.")
    return FileResponse(path=str(path), media_type="application/octet-stream", filename=path.name)


@app.get("/api/samples/{sample_id}/inspect", response_model=ScanInspection)
def inspect_sample(sample_id: str) -> ScanInspection:
    path = SAMPLE_PATHS.get(sample_id)
    if not path or not path.exists():
        raise HTTPException(status_code=404, detail="Sample dataset not found.")
    pcd = o3d.io.read_point_cloud(str(path))
    return ScanInspection(**inspect_point_cloud(pcd))


@app.post("/api/icp/sample/{sample_id}", response_model=IcpResponse)
def run_sample_icp(sample_id: str, point_to_plane: bool = True) -> IcpResponse:
    path = SAMPLE_PATHS.get(sample_id)
    if not path or not path.exists():
        raise HTTPException(status_code=404, detail="Sample dataset not found.")

    pcd = o3d.io.read_point_cloud(str(path))
    target = normalize_point_cloud(pcd, target_extent=2.0).voxel_down_sample(voxel_size=0.03)
    source = o3d.geometry.PointCloud(target)
    # Apply a known rigid misalignment (12 deg rotation + small translation) for ICP demo
    rot = source.get_rotation_matrix_from_xyz((0.12, -0.18, 0.09))
    source.rotate(rot, center=(0.0, 0.0, 0.0))
    source.translate((0.08, -0.05, 0.04))

    icp_id = str(uuid.uuid4())
    misaligned_path = RESULT_DIR / f"icp_{icp_id}_misaligned.ply"
    aligned_path = RESULT_DIR / f"icp_{icp_id}_aligned.ply"

    source_colored = o3d.geometry.PointCloud(source)
    source_colored.paint_uniform_color([0.96, 0.62, 0.04])
    o3d.io.write_point_cloud(str(misaligned_path), source_colored)

    aligned, metrics = register_icp(
        source,
        target,
        max_correspondence_distance=0.25,
        point_to_plane=point_to_plane,
    )
    aligned.paint_uniform_color([0.13, 0.77, 0.37])
    o3d.io.write_point_cloud(str(aligned_path), aligned)

    return IcpResponse(
        icp_id=icp_id,
        fitness=metrics["fitness"],
        inlier_rmse=metrics["inlier_rmse"],
        correspondence_set_size=int(metrics["correspondence_set_size"]),
        aligned_url=f"/api/icp/{icp_id}/aligned",
        misaligned_url=f"/api/icp/{icp_id}/misaligned",
    )


@app.get("/api/icp/{icp_id}/{kind}")
def get_icp_cloud(icp_id: str, kind: str) -> FileResponse:
    if kind not in ("aligned", "misaligned"):
        raise HTTPException(status_code=400, detail="Invalid ICP cloud kind.")
    target = RESULT_DIR / f"icp_{icp_id}_{kind}.ply"
    if not target.exists():
        raise HTTPException(status_code=404, detail="ICP result not found.")
    return FileResponse(path=str(target), media_type="application/octet-stream", filename=target.name)


@app.post("/api/jobs/sample/{sample_id}", response_model=JobResponse, status_code=202)
def create_sample_job(
    sample_id: str,
    params: ProcessingParams,
    background_tasks: BackgroundTasks,
) -> JobResponse:
    path = SAMPLE_PATHS.get(sample_id)
    if not path or not path.exists():
        raise HTTPException(status_code=404, detail="Sample dataset not found.")

    job_id = str(uuid.uuid4())
    job = JobResponse(
        job_id=job_id,
        status=JobStatus.PENDING,
        filename=path.name,
        params=params,
    )
    jobs[job_id] = job
    background_tasks.add_task(_run_pipeline, job_id, path, params)
    return job


@app.post("/api/jobs", response_model=JobResponse, status_code=202)
async def create_job(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    voxel_size: float = Form(0.008),
    nb_neighbors: int = Form(24),
    std_ratio: float = Form(2.2),
    normal_radius: float = Form(0.04),
    method: ReconstructionMethod = Form(ReconstructionMethod.POISSON),
    poisson_depth: int = Form(10),
    alpha: float = Form(0.10),
    smooth_iterations: int = Form(1),
    decimate_target_triangles: int = Form(0),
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
        alpha=alpha,
        smooth_iterations=smooth_iterations,
        decimate_target_triangles=decimate_target_triangles,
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


@app.get("/api/jobs/{job_id}/cleaned")
def download_cleaned_cloud(job_id: str) -> FileResponse:
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    if job.status != JobStatus.COMPLETED:
        raise HTTPException(status_code=409, detail=f"Job is not completed (status={job.status.value}).")
    target = RESULT_DIR / f"{job_id}_cleaned.ply"
    if not target.exists():
        raise HTTPException(status_code=404, detail="Cleaned point cloud not found.")
    stem = Path(job.filename).stem
    return FileResponse(
        path=str(target),
        media_type="application/octet-stream",
        filename=f"{stem}_cleaned.ply",
    )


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
