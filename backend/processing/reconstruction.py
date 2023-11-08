from pathlib import Path
import numpy as np
import open3d as o3d
import trimesh

from models import ExportFormat, ReconstructionMethod


def reconstruct_mesh(
    pcd: o3d.geometry.PointCloud,
    method: ReconstructionMethod = ReconstructionMethod.POISSON,
    poisson_depth: int = 8,
) -> o3d.geometry.TriangleMesh:
    """Reconstruct a triangle mesh from a point cloud with normals."""
    if not pcd.has_normals():
        raise ValueError("Point cloud must have normals before mesh reconstruction.")

    if method == ReconstructionMethod.POISSON:
        mesh, densities = o3d.geometry.TriangleMesh.create_from_point_cloud_poisson(
            pcd, depth=poisson_depth
        )
        densities_arr = np.asarray(densities)
        if len(densities_arr) > 0:
            threshold = np.quantile(densities_arr, 0.02)
            mesh.remove_vertices_by_mask(densities_arr < threshold)
    elif method == ReconstructionMethod.BALL_PIVOTING:
        distances = pcd.compute_nearest_neighbor_distance()
        avg_dist = float(np.mean(distances)) if len(distances) > 0 else 0.02
        radii = [avg_dist * 1.5, avg_dist * 3.0, avg_dist * 6.0]
        mesh = o3d.geometry.TriangleMesh.create_from_point_cloud_ball_pivoting(
            pcd, o3d.utility.DoubleVector(radii)
        )
    else:
        raise ValueError(f"Unsupported reconstruction method: {method}")

    mesh.compute_vertex_normals()
    return mesh


def export_mesh(
    mesh: o3d.geometry.TriangleMesh,
    output_path: Path,
    export_format: ExportFormat,
) -> Path:
    """Export an Open3D TriangleMesh to PLY, OBJ, or GLB."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    target = output_path.with_suffix(f".{export_format.value}")

    if export_format in (ExportFormat.PLY, ExportFormat.OBJ):
        ok = o3d.io.write_triangle_mesh(str(target), mesh)
        if not ok:
            raise RuntimeError(f"Failed to write mesh to {target}")
        return target

    if export_format == ExportFormat.GLB:
        vertices = np.asarray(mesh.vertices)
        faces = np.asarray(mesh.triangles)
        vertex_colors = np.asarray(mesh.vertex_colors) if mesh.has_vertex_colors() else None
        tri_mesh = trimesh.Trimesh(
            vertices=vertices,
            faces=faces,
            vertex_colors=vertex_colors,
            process=False,
        )
        tri_mesh.export(str(target), file_type="glb")
        return target

    raise ValueError(f"Unsupported export format: {export_format}")
