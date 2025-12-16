from typing import Tuple
import numpy as np
import open3d as o3d


def normalize_point_cloud(pcd: o3d.geometry.PointCloud, target_extent: float = 2.0) -> o3d.geometry.PointCloud:
    """Center a point cloud at the origin and scale its max extent to target_extent."""
    pts = np.asarray(pcd.points)
    if len(pts) == 0:
        return pcd

    min_b = pts.min(axis=0)
    max_b = pts.max(axis=0)
    center = (min_b + max_b) * 0.5
    extent = float(np.max(max_b - min_b))
    scale = target_extent / extent if extent > 1e-8 else 1.0

    normalized = o3d.geometry.PointCloud(pcd)
    normalized.translate(-center)
    normalized.scale(scale, center=(0.0, 0.0, 0.0))
    return normalized


def clean_point_cloud(
    pcd: o3d.geometry.PointCloud,
    voxel_size: float = 0.02,
    nb_neighbors: int = 20,
    std_ratio: float = 2.0,
) -> Tuple[o3d.geometry.PointCloud, dict]:
    """Normalize, downsample, and remove statistical outliers from a point cloud."""
    raw_count = len(pcd.points)
    if raw_count == 0:
        raise ValueError("Input point cloud is empty.")

    # Normalize scale so voxel_size and outlier radii behave consistently across all scan units
    normalized = normalize_point_cloud(pcd, target_extent=2.0)

    downsampled = normalized.voxel_down_sample(voxel_size=voxel_size)
    downsampled_count = len(downsampled.points)
    if downsampled_count == 0:
        downsampled = normalized
        downsampled_count = raw_count

    k = min(nb_neighbors, max(2, downsampled_count - 1))
    cleaned, _ = downsampled.remove_statistical_outlier(
        nb_neighbors=k,
        std_ratio=std_ratio,
    )
    cleaned_count = len(cleaned.points)

    if cleaned_count == 0:
        cleaned = downsampled
        cleaned_count = downsampled_count

    stats = {
        "raw_points": raw_count,
        "downsampled_points": downsampled_count,
        "cleaned_points": cleaned_count,
    }
    return cleaned, stats


def estimate_normals(
    pcd: o3d.geometry.PointCloud,
    radius: float = 0.08,
    max_nn: int = 30,
) -> o3d.geometry.PointCloud:
    """Estimate and orient point cloud normals consistently."""
    if len(pcd.points) == 0:
        raise ValueError("Cannot estimate normals on an empty point cloud.")

    # Ensure radius is large enough relative to nearest-neighbor spacing
    distances = pcd.compute_nearest_neighbor_distance()
    avg_dist = float(np.mean(distances)) if len(distances) > 0 else 0.02
    effective_radius = max(radius, avg_dist * 4.0)

    pcd.estimate_normals(
        search_param=o3d.geometry.KDTreeSearchParamHybrid(radius=effective_radius, max_nn=max_nn)
    )
    k = min(15, max(3, len(pcd.points) - 1))
    if len(pcd.points) > 3:
        pcd.orient_normals_consistent_tangent_plane(k=k)
    return pcd
