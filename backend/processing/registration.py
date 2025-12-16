from typing import Any, Dict, Tuple
import numpy as np
import open3d as o3d


def inspect_point_cloud(pcd: o3d.geometry.PointCloud) -> Dict[str, Any]:
    """Return bounding box, point count, and attribute presence for a point cloud."""
    pts = np.asarray(pcd.points)
    count = len(pts)
    if count == 0:
        return {
            "point_count": 0,
            "bounds_min": [0.0, 0.0, 0.0],
            "bounds_max": [0.0, 0.0, 0.0],
            "dimensions": [0.0, 0.0, 0.0],
            "has_colors": False,
            "has_normals": False,
        }

    bmin = np.round(pts.min(axis=0), 4).tolist()
    bmax = np.round(pts.max(axis=0), 4).tolist()
    dims = np.round(pts.max(axis=0) - pts.min(axis=0), 4).tolist()
    return {
        "point_count": count,
        "bounds_min": bmin,
        "bounds_max": bmax,
        "dimensions": dims,
        "has_colors": pcd.has_colors(),
        "has_normals": pcd.has_normals(),
    }


def register_icp(
    source: o3d.geometry.PointCloud,
    target: o3d.geometry.PointCloud,
    max_correspondence_distance: float = 0.15,
    point_to_plane: bool = True,
) -> Tuple[o3d.geometry.PointCloud, Dict[str, Any]]:
    """Align source point cloud onto target point cloud using ICP."""
    if len(source.points) == 0 or len(target.points) == 0:
        raise ValueError("Both source and target point clouds must be non-empty.")

    if point_to_plane:
        if not source.has_normals():
            source.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(radius=0.1, max_nn=30))
        if not target.has_normals():
            target.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(radius=0.1, max_nn=30))
        estimation = o3d.pipelines.registration.TransformationEstimationPointToPlane()
    else:
        estimation = o3d.pipelines.registration.TransformationEstimationPointToPoint()

    result = o3d.pipelines.registration.registration_icp(
        source,
        target,
        max_correspondence_distance,
        np.eye(4),
        estimation,
    )
    aligned = o3d.geometry.PointCloud(source)
    aligned.transform(result.transformation)

    metrics = {
        "fitness": round(float(result.fitness), 4),
        "inlier_rmse": round(float(result.inlier_rmse), 6),
        "correspondence_set_size": int(len(result.correspondence_set)),
    }
    return aligned, metrics
