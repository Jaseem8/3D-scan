import type {
  IcpResponse,
  JobResponse,
  ProcessingParams,
  SampleDataset,
  ScanInspection,
} from "../types";

const API_BASE = import.meta.env.VITE_API_BASE ?? "";

export async function fetchSamples(): Promise<SampleDataset[]> {
  const res = await fetch(`${API_BASE}/api/samples`);
  if (!res.ok) {
    throw new Error("Failed to load sample datasets");
  }
  return res.json();
}

export function getSampleFileUrl(sampleId: string): string {
  return `${API_BASE}/api/samples/${sampleId}/file`;
}

export async function inspectSample(sampleId: string): Promise<ScanInspection> {
  const res = await fetch(`${API_BASE}/api/samples/${sampleId}/inspect`);
  if (!res.ok) {
    throw new Error("Failed to inspect sample dataset");
  }
  return res.json();
}

export async function runSampleIcp(
  sampleId: string,
  pointToPlane: boolean = true
): Promise<IcpResponse> {
  const res = await fetch(
    `${API_BASE}/api/icp/sample/${sampleId}?point_to_plane=${pointToPlane}`,
    { method: "POST" }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "ICP registration failed");
  }
  return res.json();
}

export async function submitSampleJob(
  sampleId: string,
  params: ProcessingParams
): Promise<JobResponse> {
  const res = await fetch(`${API_BASE}/api/jobs/sample/${sampleId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Failed to submit sample job");
  }
  return res.json();
}

export async function submitReconstructionJob(
  file: File,
  params: ProcessingParams
): Promise<JobResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("voxel_size", String(params.voxel_size));
  form.append("nb_neighbors", String(params.nb_neighbors));
  form.append("std_ratio", String(params.std_ratio));
  form.append("normal_radius", String(params.normal_radius));
  form.append("method", params.method);
  form.append("poisson_depth", String(params.poisson_depth));
  form.append("alpha", String(params.alpha));
  form.append("smooth_iterations", String(params.smooth_iterations));
  form.append("decimate_target_triangles", String(params.decimate_target_triangles));
  form.append("export_format", params.export_format);

  const res = await fetch(`${API_BASE}/api/jobs`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Failed to submit job");
  }

  return res.json();
}

export async function fetchJobStatus(jobId: string): Promise<JobResponse> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}`);
  if (!res.ok) {
    throw new Error("Failed to fetch job status");
  }
  return res.json();
}

export function getDownloadUrl(jobId: string, format: string): string {
  return `${API_BASE}/api/jobs/${jobId}/download?format=${format}`;
}

export function getCleanedCloudUrl(jobId: string): string {
  return `${API_BASE}/api/jobs/${jobId}/cleaned`;
}
