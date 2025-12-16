from pathlib import Path
import open3d as o3d
from fastapi.testclient import TestClient

from main import app
from models import ExportFormat, ReconstructionMethod
from processing import (
    clean_point_cloud,
    estimate_normals,
    export_mesh,
    inspect_point_cloud,
    reconstruct_mesh,
    register_icp,
)

client = TestClient(app)


def _make_sphere_pcd(n_points: int = 1200) -> o3d.geometry.PointCloud:
    mesh = o3d.geometry.TriangleMesh.create_sphere(radius=1.0, resolution=20)
    pcd = mesh.sample_points_uniformly(number_of_points=n_points)
    return pcd


def test_health_check() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_clean_and_reconstruct_poisson(tmp_path: Path) -> None:
    pcd = _make_sphere_pcd()
    cleaned, stats = clean_point_cloud(pcd, voxel_size=0.05, nb_neighbors=15, std_ratio=2.0)
    assert stats["raw_points"] == 1200
    assert stats["cleaned_points"] > 0

    cleaned = estimate_normals(cleaned, radius=0.2)
    assert cleaned.has_normals()

    mesh = reconstruct_mesh(cleaned, method=ReconstructionMethod.POISSON, poisson_depth=6)
    assert len(mesh.vertices) > 0
    assert len(mesh.triangles) > 0

    glb_path = export_mesh(mesh, tmp_path / "sphere", ExportFormat.GLB)
    assert glb_path.exists()
    assert glb_path.stat().st_size > 0


def test_reconstruct_ball_pivoting() -> None:
    pcd = _make_sphere_pcd(1500)
    cleaned, _ = clean_point_cloud(pcd, voxel_size=0.05)
    cleaned = estimate_normals(cleaned, radius=0.2)
    mesh = reconstruct_mesh(cleaned, method=ReconstructionMethod.BALL_PIVOTING)
    assert len(mesh.vertices) > 0


def test_reconstruct_alpha_shapes() -> None:
    pcd = _make_sphere_pcd(1500)
    cleaned, _ = clean_point_cloud(pcd, voxel_size=0.05)
    cleaned = estimate_normals(cleaned, radius=0.2)
    mesh = reconstruct_mesh(cleaned, method=ReconstructionMethod.ALPHA_SHAPES, alpha=0.25)
    assert len(mesh.vertices) > 0


def test_inspect_and_icp() -> None:
    target = _make_sphere_pcd(1000)
    info = inspect_point_cloud(target)
    assert info["point_count"] == 1000
    assert len(info["dimensions"]) == 3

    source = o3d.geometry.PointCloud(target)
    source.translate((0.05, -0.04, 0.03))
    aligned, metrics = register_icp(source, target, max_correspondence_distance=0.3)
    assert len(aligned.points) == 1000
    assert metrics["fitness"] > 0.5


def test_upload_unsupported_extension() -> None:
    res = client.post(
        "/api/jobs",
        files={"file": ("model.txt", b"hello", "text/plain")},
    )
    assert res.status_code == 400
