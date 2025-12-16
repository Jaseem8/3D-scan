from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class ReconstructionMethod(str, Enum):
    POISSON = "poisson"
    BALL_PIVOTING = "ball_pivoting"
    ALPHA_SHAPES = "alpha_shapes"


class ExportFormat(str, Enum):
    GLB = "glb"
    PLY = "ply"
    OBJ = "obj"


class ProcessingParams(BaseModel):
    voxel_size: float = Field(default=0.008, gt=0.0, le=1.0, description="Voxel size for downsampling")
    nb_neighbors: int = Field(default=24, ge=5, le=100, description="Neighbors for statistical outlier removal")
    std_ratio: float = Field(default=2.2, gt=0.1, le=5.0, description="Standard deviation ratio for outlier removal")
    normal_radius: float = Field(default=0.04, gt=0.001, le=1.0, description="Search radius for normal estimation")
    method: ReconstructionMethod = Field(default=ReconstructionMethod.POISSON)
    poisson_depth: int = Field(default=10, ge=4, le=12, description="Octree depth for Poisson reconstruction")
    alpha: float = Field(default=0.10, gt=0.01, le=2.0, description="Alpha radius for Alpha Shapes reconstruction")
    smooth_iterations: int = Field(default=1, ge=0, le=20, description="Laplacian smoothing iterations")
    decimate_target_triangles: int = Field(default=0, ge=0, le=200000, description="Target triangle count for decimation (0 = disabled)")
    export_format: ExportFormat = Field(default=ExportFormat.GLB)


class JobStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class ScanInspection(BaseModel):
    point_count: int
    bounds_min: list[float]
    bounds_max: list[float]
    dimensions: list[float]
    has_colors: bool
    has_normals: bool


class IcpResponse(BaseModel):
    icp_id: str
    fitness: float
    inlier_rmse: float
    correspondence_set_size: int
    aligned_url: str
    misaligned_url: str


class ProcessingMetrics(BaseModel):
    raw_points: int
    downsampled_points: int
    cleaned_points: int
    mesh_vertices: int
    mesh_triangles: int
    processing_time_sec: float


class JobResponse(BaseModel):
    job_id: str
    status: JobStatus
    filename: str
    params: ProcessingParams
    metrics: Optional[ProcessingMetrics] = None
    inspection: Optional[ScanInspection] = None
    error: Optional[str] = None
    download_url: Optional[str] = None
    cleaned_url: Optional[str] = None
