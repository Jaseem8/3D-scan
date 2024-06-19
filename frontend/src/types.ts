export type ReconstructionMethod = "poisson" | "ball_pivoting";
export type ExportFormat = "glb" | "ply" | "obj";
export type JobStatus = "pending" | "processing" | "completed" | "failed";
export type ViewMode = "after" | "before" | "overlay";

export interface ProcessingParams {
  voxel_size: number;
  nb_neighbors: number;
  std_ratio: number;
  normal_radius: number;
  method: ReconstructionMethod;
  poisson_depth: number;
  export_format: ExportFormat;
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
  error?: string | null;
  download_url?: string | null;
}

export interface ViewerSettings {
  viewMode: ViewMode;
  wireframe: boolean;
  pointSize: number;
  lightIntensity: number;
}
