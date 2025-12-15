from pathlib import Path
from typing import Dict, List
import numpy as np
import open3d as o3d
from pydantic import BaseModel


class SampleDataset(BaseModel):
    id: str
    name: str
    description: str
    points_approx: int
    filename: str


SAMPLE_CATALOG: List[SampleDataset] = [
    SampleDataset(id="lucy_statue_100k", name="[Statue] Lucy Statue", description="Stanford Lucy statue scan (100k faces)", points_approx=50002, filename="lucy_statue_100k.ply"),
    SampleDataset(id="stanford_dragon_80k", name="[Creature] Stanford Dragon", description="High-res Stanford Dragon sculpture scan", points_approx=80000, filename="stanford_dragon_80k.ply"),
    SampleDataset(id="stanford_bunny_60k", name="[Animal] Stanford Bunny (PCD)", description="Classic Stanford Bunny point cloud", points_approx=60000, filename="stanford_bunny_60k.pcd"),
    SampleDataset(id="dolphins_60k", name="[Marine] Dolphins", description="Swimming dolphins 3D scan", points_approx=60000, filename="dolphins_60k.ply"),
    SampleDataset(id="utah_teapot_60k", name="[CAD] Utah Teapot", description="Classic household CAD benchmark model", points_approx=60000, filename="utah_teapot_60k.ply"),
    SampleDataset(id="city_block_70k", name="[Urban Map] City Block", description="Multi-building architectural urban scan", points_approx=70000, filename="city_block_70k.ply"),
    SampleDataset(id="hillside_campus_100k", name="[Urban Terrain] Hillside Campus", description="Rolling hills with 7 buildings, tower & trees", points_approx=100400, filename="hillside_campus_100k.ply"),
    SampleDataset(id="bridge_valley_90k", name="[Civil / Infra] Valley & Bridge", description="River gorge terrain, multi-pier bridge & buildings", points_approx=90100, filename="bridge_valley_90k.ply"),
    SampleDataset(id="industrial_plant_90k", name="[Industrial] Refinery & Tanks", description="Storage tanks, pipe rack, plant buildings & stack", points_approx=90400, filename="industrial_plant_90k.ply"),
    SampleDataset(id="medieval_castle_110k", name="[Architecture] Medieval Castle", description="Curtain walls, 4 turrets, gatehouse & keep", points_approx=110000, filename="medieval_castle_110k.ply"),
    SampleDataset(id="wind_farm_ridge_100k", name="[Energy / Terrain] Wind Farm Ridge", description="Mountain ridge with 5 rotor wind turbines & substation", points_approx=100400, filename="wind_farm_ridge_100k.ply"),
    SampleDataset(id="coastal_lighthouse_100k", name="[Coastal / Landmark] Cliff Lighthouse", description="Steep coastal cliff, lighthouse, cottage & pier dock", points_approx=100100, filename="coastal_lighthouse_100k.ply"),
    SampleDataset(id="spiral_amphitheater_100k", name="[Civic / Structure] Tiered Amphitheater", description="6 stepped tiers, stage, backdrop & colonnade pillars", points_approx=100000, filename="spiral_amphitheater_100k.ply"),
    SampleDataset(id="metropolis_skyline_500k", name="[Urban LiDAR] Metropolis Skyline", description="500k-pt river city, 15 towers, bridge, stadium & spire", points_approx=500000, filename="metropolis_skyline_500k.ply"),
    SampleDataset(id="terrain_patch", name="[LiDAR Map] Terrain Elevation", description="Synthetic LiDAR terrain surface with hills", points_approx=122500, filename="terrain_patch.ply"),
    SampleDataset(id="wave_ripple_62k", name="[Bathymetry] Wave Ripple", description="Damped radial wave surface grid", points_approx=62500, filename="wave_ripple_62k.ply"),
    SampleDataset(id="industrial_pipe_60k", name="[Mechanical] Flanged Pipe", description="Industrial flanged pipe assembly", points_approx=60000, filename="industrial_pipe_60k.ply"),
    SampleDataset(id="double_helix_60k", name="[Molecular] Double Helix", description="Twin spiral molecular scan", points_approx=60000, filename="double_helix_60k.ply"),
    SampleDataset(id="trefoil_knot_60k", name="[Topology] Trefoil Knot", description="Dense 3D knotted tube surface", points_approx=60000, filename="trefoil_knot_60k.ply"),
    SampleDataset(id="torus_ring", name="[Primitive] Torus Ring", description="Donut-shaped scan ideal for Poisson & Ball Pivoting", points_approx=120000, filename="torus_ring.ply"),
    SampleDataset(id="noisy_sphere", name="[Calibration] Noisy Sphere", description="Unit sphere with sensor noise & outliers", points_approx=120000, filename="noisy_sphere.ply"),
]


def _add_noise_and_outliers(pcd: o3d.geometry.PointCloud, noise_std: float = 0.008, outlier_ratio: float = 0.04) -> o3d.geometry.PointCloud:
    pts = np.asarray(pcd.points)
    rng = np.random.default_rng(42)
    noisy = pts + rng.normal(0.0, noise_std, size=pts.shape)

    n_outliers = max(10, int(len(pts) * outlier_ratio))
    bounds = pts.max(axis=0) - pts.min(axis=0)
    center = np.mean(pts, axis=0)
    outliers = center + rng.uniform(-0.8, 0.8, size=(n_outliers, 3)) * np.maximum(bounds, 1.0)

    all_pts = np.vstack([noisy, outliers])
    out = o3d.geometry.PointCloud()
    out.points = o3d.utility.Vector3dVector(all_pts)

    # Height-based color gradient
    z = all_pts[:, 2]
    z_span = float(z.max() - z.min())
    z_norm = (z - z.min()) / (z_span + 1e-8)
    colors = np.column_stack([0.2 + 0.7 * z_norm, 0.55 * np.ones_like(z_norm), 0.9 - 0.6 * z_norm])
    out.colors = o3d.utility.Vector3dVector(colors)
    return out


def _generate_sample_pcd(sample_id: str) -> o3d.geometry.PointCloud:
    if sample_id == "noisy_sphere":
        mesh = o3d.geometry.TriangleMesh.create_sphere(radius=1.0, resolution=24)
        return _add_noise_and_outliers(mesh.sample_points_uniformly(2500))
    if sample_id == "torus_ring":
        mesh = o3d.geometry.TriangleMesh.create_torus(torus_radius=1.0, tube_radius=0.35, radial_resolution=30, tubular_resolution=20)
        return _add_noise_and_outliers(mesh.sample_points_uniformly(3000))
    if sample_id == "trefoil_knot":
        t = np.linspace(0, 2 * np.pi, 3200)
        x = np.sin(t) + 2 * np.sin(2 * t)
        y = np.cos(t) - 2 * np.cos(2 * t)
        z = -np.sin(3 * t)
        pts = np.column_stack([x, y, z]) * 0.4
        pcd = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(pts))
        return _add_noise_and_outliers(pcd, noise_std=0.02)
    if sample_id == "terrain_patch":
        gx, gy = np.meshgrid(np.linspace(-1.5, 1.5, 60), np.linspace(-1.5, 1.5, 60))
        gz = 0.35 * np.sin(2.0 * gx) * np.cos(2.0 * gy) + 0.15 * np.cos(4.0 * gx)
        pts = np.column_stack([gx.ravel(), gy.ravel(), gz.ravel()])
        pcd = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(pts))
        return _add_noise_and_outliers(pcd, noise_std=0.006)
    if sample_id == "cylinder_pipe":
        mesh = o3d.geometry.TriangleMesh.create_cylinder(radius=0.6, height=1.8, resolution=30, split=6)
        return _add_noise_and_outliers(mesh.sample_points_uniformly(2400))
    if sample_id == "cone_frustum":
        mesh = o3d.geometry.TriangleMesh.create_cone(radius=0.9, height=1.6, resolution=30, split=6)
        return _add_noise_and_outliers(mesh.sample_points_uniformly(2200))
    if sample_id == "mobius_strip":
        u = np.linspace(0, 2 * np.pi, 140)
        v = np.linspace(-0.35, 0.35, 20)
        uu, vv = np.meshgrid(u, v)
        x = (1 + 0.5 * vv * np.cos(uu / 2)) * np.cos(uu)
        y = (1 + 0.5 * vv * np.cos(uu / 2)) * np.sin(uu)
        z = 0.5 * vv * np.sin(uu / 2)
        pts = np.column_stack([x.ravel(), y.ravel(), z.ravel()])
        pcd = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(pts))
        return _add_noise_and_outliers(pcd, noise_std=0.006)
    if sample_id == "double_helix":
        t = np.linspace(0, 6 * np.pi, 1300)
        pts1 = np.column_stack([0.6 * np.cos(t), 0.6 * np.sin(t), t * 0.12 - 1.1])
        pts2 = np.column_stack([0.6 * np.cos(t + np.pi), 0.6 * np.sin(t + np.pi), t * 0.12 - 1.1])
        pts = np.vstack([pts1, pts2])
        pcd = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(pts))
        return _add_noise_and_outliers(pcd, noise_std=0.015)
    if sample_id == "cube_frame":
        mesh = o3d.geometry.TriangleMesh.create_box(1.6, 1.6, 1.6).translate([-0.8, -0.8, -0.8])
        return _add_noise_and_outliers(mesh.sample_points_uniformly(2000))
    if sample_id == "wave_ripple":
        gx, gy = np.meshgrid(np.linspace(-1.5, 1.5, 45), np.linspace(-1.5, 1.5, 45))
        r = np.hypot(gx, gy)
        gz = 0.4 * np.cos(4 * r) * np.exp(-0.4 * r)
        pts = np.column_stack([gx.ravel(), gy.ravel(), gz.ravel()])
        pcd = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(pts))
        return _add_noise_and_outliers(pcd, noise_std=0.005)
    raise KeyError(f"Unknown sample_id: {sample_id}")


def ensure_samples_generated(samples_dir: Path) -> Dict[str, Path]:
    samples_dir.mkdir(parents=True, exist_ok=True)
    candidate_dirs = [
        Path(__file__).resolve().parent / "datasets",
        Path(__file__).resolve().parent.parent / "datasets",
        Path("/app/datasets"),
    ]
    paths: Dict[str, Path] = {}
    for item in SAMPLE_CATALOG:
        found = next((d / item.filename for d in candidate_dirs if (d / item.filename).exists()), None)
        if found is not None:
            paths[item.id] = found
            continue
        path = samples_dir / item.filename
        if not path.exists():
            try:
                pcd = _generate_sample_pcd(item.id)
                o3d.io.write_point_cloud(str(path), pcd)
            except KeyError:
                continue
        if path.exists():
            paths[item.id] = path
    return paths
