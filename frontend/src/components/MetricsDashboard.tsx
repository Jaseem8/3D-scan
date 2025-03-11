import type { ProcessingMetrics } from "../types";

interface MetricsDashboardProps {
  metrics: ProcessingMetrics | null | undefined;
}

export function MetricsDashboard({ metrics }: MetricsDashboardProps) {
  if (!metrics) {
    return (
      <div className="metrics-empty">
        Run a reconstruction job to inspect point-cloud &amp; mesh metrics.
      </div>
    );
  }

  return (
    <div className="metrics-grid">
      <div className="metric-card">
        <span className="metric-label">Raw Points</span>
        <strong>{metrics.raw_points.toLocaleString()}</strong>
      </div>
      <div className="metric-card">
        <span className="metric-label">Cleaned Points</span>
        <strong>{metrics.cleaned_points.toLocaleString()}</strong>
      </div>
      <div className="metric-card">
        <span className="metric-label">Mesh Vertices</span>
        <strong>{metrics.mesh_vertices.toLocaleString()}</strong>
      </div>
      <div className="metric-card">
        <span className="metric-label">Mesh Triangles</span>
        <strong>{metrics.mesh_triangles.toLocaleString()}</strong>
      </div>
      <div className="metric-card">
        <span className="metric-label">Processing Time</span>
        <strong>{metrics.processing_time_sec}s</strong>
      </div>
    </div>
  );
}
