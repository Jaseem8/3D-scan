from pathlib import Path
import numpy as np
import open3d as o3d
import trimesh

from models import ExportFormat, ReconstructionMethod


def reconstruct_mesh(
    pcd: o3d.geometry.PointCloud,
    method: ReconstructionMethod = ReconstructionMethod.POISSON,
    poisson_depth: int = 8,
    alpha: float = 0.12,
    smooth_iterations: int = 2,
    decimate_target_triangles: int = 0,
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
    elif method == ReconstructionMethod.ALPHA_SHAPES:
        mesh = o3d.geometry.TriangleMesh.create_from_point_cloud_alpha_shape(pcd, alpha)
    else:
        raise ValueError(f"Unsupported reconstruction method: {method}")

    mesh.remove_duplicated_vertices()
    mesh.remove_degenerate_triangles()
    mesh.remove_duplicated_triangles()
    mesh.remove_unreferenced_vertices()

    if smooth_iterations > 0 and len(mesh.triangles) > 0:
        mesh = mesh.filter_smooth_laplacian(number_of_iterations=smooth_iterations)
        verts = np.asarray(mesh.vertices)
        bad_mask = ~np.isfinite(verts).all(axis=1)
        if np.any(bad_mask):
            mesh.remove_vertices_by_mask(bad_mask)

    if decimate_target_triangles > 0 and len(mesh.triangles) > decimate_target_triangles:
        mesh = mesh.simplify_quadric_decimation(target_number_of_triangles=decimate_target_triangles)
        mesh.remove_unreferenced_vertices()

    verts = np.asarray(mesh.vertices)
    if len(verts) > 0:
        bad_mask = ~np.isfinite(verts).all(axis=1)
        if np.any(bad_mask):
            mesh.remove_vertices_by_mask(bad_mask)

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
        vertex_colors = None
        if mesh.has_vertex_colors():
            vc = np.asarray(mesh.vertex_colors)
            if len(vc) == len(vertices) and float(np.max(vc)) > 0.0:
                if float(np.max(vc)) <= 1.0:
                    vc = np.clip(vc * 255.0, 0, 255).astype(np.uint8)
                else:
                    vc = np.clip(vc, 0, 255).astype(np.uint8)
                vertex_colors = vc
        if vertex_colors is None and len(vertices) > 0:
            vertex_colors = np.tile(
                np.array([148, 163, 184, 255], dtype=np.uint8),
                (len(vertices), 1),
            )
        tri_mesh = trimesh.Trimesh(
            vertices=vertices,
            faces=faces,
            vertex_colors=vertex_colors,
            process=False,
        )
        tri_mesh.export(str(target), file_type="glb")
        return target

    raise ValueError(f"Unsupported export format: {export_format}")
