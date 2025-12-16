export type ReconstructionMethod = "poisson" | "ball_pivoting" | "alpha_shapes";
export type ExportFormat = "glb" | "ply" | "obj";
export type JobStatus = "pending" | "processing" | "completed" | "failed";
export type ViewMode = "after" | "before" | "cleaned" | "overlay" | "icp";
export type BackgroundTheme = "slate" | "midnight" | "light";

export interface ProcessingParams {
  voxel_size: number;
  nb_neighbors: number;
  std_ratio: number;
  normal_radius: number;
  method: ReconstructionMethod;
  poisson_depth: number;
  alpha: number;
  smooth_iterations: number;
  decimate_target_triangles: number;
  export_format: ExportFormat;
}

export interface ScanInspection {
  point_count: number;
  bounds_min: number[];
  bounds_max: number[];
  dimensions: number[];
  has_colors: boolean;
  has_normals: boolean;
}

export interface IcpResponse {
  icp_id: string;
  fitness: number;
  inlier_rmse: number;
  correspondence_set_size: number;
  aligned_url: string;
  misaligned_url: string;
}

export interface ProcessingMetrics {
  raw_points: number;
  downsampled_points: number;
  cleaned_points: number;
  mesh_vertices: number;
  mesh_triangles: number;
  processing_time_sec: number;
}

export interface JobResponse {
  job_id: string;
  status: JobStatus;
  filename: string;
  params: ProcessingParams;
  metrics?: ProcessingMetrics | null;
  inspection?: ScanInspection | null;
  error?: string | null;
  download_url?: string | null;
  cleaned_url?: string | null;
}

export interface SampleDataset {
  id: string;
  name: string;
  description: string;
  points_approx: number;
  filename: string;
}

export interface RunHistoryItem {
  id: string;
  filename: string;
  method: ReconstructionMethod;
  voxel_size: number;
  cleaned_points: number;
  mesh_triangles: number;
  processing_time_sec: number;
}

export interface ViewerSettings {
  viewMode: ViewMode;
  wireframe: boolean;
  autoRotate: boolean;
  showGrid: boolean;
  showAxes: boolean;
  background: BackgroundTheme;
  pointSize: number;
  lightIntensity: number;
}
