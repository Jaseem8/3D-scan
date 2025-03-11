import { useEffect, useState } from "react";
import { MetricsDashboard } from "./components/MetricsDashboard";
import { fetchJobStatus, getDownloadUrl, submitReconstructionJob } from "./services/api";
import type {
  ExportFormat,
  JobResponse,
  ProcessingParams,
  ReconstructionMethod,
  ViewerSettings,
  ViewMode,
} from "./types";
import { ThreeViewer } from "./viewer/ThreeViewer";

const DEFAULT_PARAMS: ProcessingParams = {
  voxel_size: 0.02,
  nb_neighbors: 20,
  std_ratio: 2.0,
  normal_radius: 0.05,
  method: "poisson",
  poisson_depth: 8,
  export_format: "glb",
};

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [params, setParams] = useState<ProcessingParams>(DEFAULT_PARAMS);
  const [job, setJob] = useState<JobResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [viewer, setViewer] = useState<ViewerSettings>({
    viewMode: "after",
    wireframe: false,
    pointSize: 0.02,
    lightIntensity: 1.2,
  });

  useEffect(() => {
    if (!job || job.status === "completed" || job.status === "failed") return;
    const timer = setInterval(async () => {
      try {
        const updated = await fetchJobStatus(job.job_id);
        setJob(updated);
        if (updated.status === "failed" && updated.error) {
          setError(updated.error);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Polling failed");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [job]);

  const handleSubmit = async () => {
    if (!file) return;
    setError(null);
    setSubmitting(true);
    try {
      const created = await submitReconstructionJob(file, params);
      setJob(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  const meshUrl =
    job?.status === "completed" && params.export_format === "glb"
      ? getDownloadUrl(job.job_id, "glb")
      : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>Scan-to-3D Reconstruction Studio</h1>
          <p>Point-cloud cleaning, normal estimation &amp; surface mesh reconstruction</p>
        </div>
        {job?.status === "completed" && (
          <a
            className="btn primary"
            href={getDownloadUrl(job.job_id, params.export_format)}
            download
          >
            Download .{params.export_format.toUpperCase()}
          </a>
        )}
      </header>

      <div className="studio-layout">
        <aside className="sidebar">
          <section className="card">
            <h2>1. Upload Point Cloud</h2>
            <label className="dropzone">
              <input
                type="file"
                accept=".ply,.pcd"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <span>{file ? file.name : "Drop or select .PLY / .PCD file"}</span>
            </label>
          </section>

          <section className="card">
            <h2>2. Pipeline Parameters</h2>
            <label className="field">
              <span>Method</span>
              <select
                value={params.method}
                onChange={(e) =>
                  setParams({ ...params, method: e.target.value as ReconstructionMethod })
                }
              >
                <option value="poisson">Poisson Surface</option>
                <option value="ball_pivoting">Ball Pivoting</option>
              </select>
            </label>

            <label className="field">
              <span>Voxel Size ({params.voxel_size})</span>
              <input
                type="range"
                min="0.005"
                max="0.1"
                step="0.005"
                value={params.voxel_size}
                onChange={(e) =>
                  setParams({ ...params, voxel_size: Number(e.target.value) })
                }
              />
            </label>

            <label className="field">
              <span>Outlier Std Ratio ({params.std_ratio})</span>
              <input
                type="range"
                min="0.5"
                max="4.0"
                step="0.1"
                value={params.std_ratio}
                onChange={(e) =>
                  setParams({ ...params, std_ratio: Number(e.target.value) })
                }
              />
            </label>

            {params.method === "poisson" && (
              <label className="field">
                <span>Poisson Depth ({params.poisson_depth})</span>
                <input
                  type="range"
                  min="5"
                  max="11"
                  step="1"
                  value={params.poisson_depth}
                  onChange={(e) =>
                    setParams({ ...params, poisson_depth: Number(e.target.value) })
                  }
                />
              </label>
            )}

            <label className="field">
              <span>Export Format</span>
              <select
                value={params.export_format}
                onChange={(e) =>
                  setParams({ ...params, export_format: e.target.value as ExportFormat })
                }
              >
                <option value="glb">GLB (Web 3D)</option>
                <option value="ply">PLY</option>
                <option value="obj">OBJ</option>
              </select>
            </label>

            <button
              className="btn primary full"
              disabled={!file || submitting || job?.status === "processing"}
              onClick={handleSubmit}
            >
              {job?.status === "processing"
                ? "Reconstructing..."
                : submitting
                ? "Uploading..."
                : "Run Reconstruction"}
            </button>

            {error && <div className="error-banner">{error}</div>}
          </section>

          <section className="card">
            <h2>3. Viewer Controls</h2>
            <label className="field">
              <span>View Mode</span>
              <select
                value={viewer.viewMode}
                onChange={(e) =>
                  setViewer({ ...viewer, viewMode: e.target.value as ViewMode })
                }
              >
                <option value="after">Reconstructed Mesh</option>
                <option value="before">Raw Point Cloud</option>
                <option value="overlay">Overlay (Before + After)</option>
              </select>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={viewer.wireframe}
                onChange={(e) => setViewer({ ...viewer, wireframe: e.target.checked })}
              />
              <span>Wireframe Mode</span>
            </label>

            <label className="field">
              <span>Point Size ({viewer.pointSize})</span>
              <input
                type="range"
                min="0.005"
                max="0.08"
                step="0.005"
                value={viewer.pointSize}
                onChange={(e) =>
                  setViewer({ ...viewer, pointSize: Number(e.target.value) })
                }
              />
            </label>

            <label className="field">
              <span>Light Intensity ({viewer.lightIntensity})</span>
              <input
                type="range"
                min="0.2"
                max="2.5"
                step="0.1"
                value={viewer.lightIntensity}
                onChange={(e) =>
                  setViewer({ ...viewer, lightIntensity: Number(e.target.value) })
                }
              />
            </label>
          </section>
        </aside>

        <main className="workspace">
          <ThreeViewer rawFile={file} meshUrl={meshUrl} settings={viewer} />
          <MetricsDashboard metrics={job?.metrics} />
        </main>
      </div>
    </div>
  );
}
