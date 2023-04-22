from typing import Tuple
import open3d as o3d


def clean_point_cloud(
    pcd: o3d.geometry.PointCloud,
    voxel_size: float = 0.02,
    nb_neighbors: int = 20,
    std_ratio: float = 2.0,
) -> Tuple[o3d.geometry.PointCloud, dict]:
    """Downsample and remove statistical outliers from a point cloud."""
    raw_count = len(pcd.points)
    if raw_count == 0:
        raise ValueError("Input point cloud is empty.")

    downsampled = pcd.voxel_down_sample(voxel_size=voxel_size)
    downsampled_count = len(downsampled.points)

    cleaned, _ = downsampled.remove_statistical_outlier(
        nb_neighbors=nb_neighbors,
        std_ratio=std_ratio,
    )
    cleaned_count = len(cleaned.points)

    if cleaned_count == 0:
        raise ValueError("Point cloud has no remaining points after cleaning.")

    stats = {
        "raw_points": raw_count,
        "downsampled_points": downsampled_count,
        "cleaned_points": cleaned_count,
    }
    return cleaned, stats


def estimate_normals(
    pcd: o3d.geometry.PointCloud,
    radius: float = 0.05,
    max_nn: int = 30,
) -> o3d.geometry.PointCloud:
    """Estimate and orient point cloud normals consistently."""
    pcd.estimate_normals(
        search_param=o3d.geometry.KDTreeSearchParamHybrid(radius=radius, max_nn=max_nn)
    )
    pcd.orient_normals_consistent_tangent_plane(k=min(15, len(pcd.points) - 1))
    return pcd
