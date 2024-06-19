import type { JobResponse, ProcessingParams } from "../types";

const API_BASE = import.meta.env.VITE_API_BASE ?? "";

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
