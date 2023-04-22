from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class ReconstructionMethod(str, Enum):
    POISSON = "poisson"
    BALL_PIVOTING = "ball_pivoting"


class ExportFormat(str, Enum):
    GLB = "glb"
    PLY = "ply"
    OBJ = "obj"


class ProcessingParams(BaseModel):
    voxel_size: float = Field(default=0.02, gt=0.0, le=1.0, description="Voxel size for downsampling")
    nb_neighbors: int = Field(default=20, ge=5, le=100, description="Neighbors for statistical outlier removal")
    std_ratio: float = Field(default=2.0, gt=0.1, le=5.0, description="Standard deviation ratio for outlier removal")
    normal_radius: float = Field(default=0.05, gt=0.001, le=1.0, description="Search radius for normal estimation")
    method: ReconstructionMethod = Field(default=ReconstructionMethod.POISSON)
    poisson_depth: int = Field(default=8, ge=4, le=12, description="Octree depth for Poisson reconstruction")
    export_format: ExportFormat = Field(default=ExportFormat.GLB)


class JobStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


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
    error: Optional[str] = None
    download_url: Optional[str] = None
