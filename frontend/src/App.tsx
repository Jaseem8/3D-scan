import { useEffect, useRef, useState } from "react";
import { InfoTooltip } from "./components/InfoTooltip";
import { MetricsDashboard } from "./components/MetricsDashboard";
import { SampleSelect } from "./components/SampleSelect";
import {
  fetchJobStatus,
  fetchSamples,
  getCleanedCloudUrl,
  getDownloadUrl,
  getSampleFileUrl,
  inspectSample,
  runSampleIcp,
  submitReconstructionJob,
  submitSampleJob,
} from "./services/api";
import type {
  BackgroundTheme,
  ExportFormat,
  IcpResponse,
  JobResponse,
  ProcessingParams,
  ReconstructionMethod,
  RunHistoryItem,
  SampleDataset,
  ScanInspection,
  ViewerSettings,
  ViewMode,
} from "./types";
import { ThreeViewer } from "./viewer/ThreeViewer";

type SidebarTab = "mesh" | "view" | "icp";

const DEFAULT_PARAMS: ProcessingParams = {
  voxel_size: 0.008,
  nb_neighbors: 24,
  std_ratio: 2.2,
  normal_radius: 0.04,
  method: "poisson",
  poisson_depth: 10,
  alpha: 0.1,
  smooth_iterations: 1,
  decimate_target_triangles: 0,
  export_format: "glb",
};

const FALLBACK_SAMPLES: SampleDataset[] = [
  { id: "lucy_statue_100k", name: "[Statue] Lucy Statue", description: "Stanford Lucy statue scan (100k faces)", points_approx: 50002, filename: "lucy_statue_100k.ply" },
  { id: "stanford_dragon_80k", name: "[Creature] Stanford Dragon", description: "High-res Stanford Dragon sculpture scan", points_approx: 80000, filename: "stanford_dragon_80k.ply" },
  { id: "stanford_bunny_60k", name: "[Animal] Stanford Bunny (PCD)", description: "Classic Stanford Bunny point cloud", points_approx: 60000, filename: "stanford_bunny_60k.pcd" },
  { id: "dolphins_60k", name: "[Marine] Dolphins", description: "Swimming dolphins 3D scan", points_approx: 60000, filename: "dolphins_60k.ply" },
  { id: "utah_teapot_60k", name: "[CAD] Utah Teapot", description: "Classic household CAD benchmark model", points_approx: 60000, filename: "utah_teapot_60k.ply" },
  { id: "city_block_70k", name: "[Urban Map] City Block", description: "Multi-building architectural urban scan", points_approx: 70000, filename: "city_block_70k.ply" },
  { id: "hillside_campus_100k", name: "[Urban Terrain] Hillside Campus", description: "Rolling hills with 7 buildings, tower & trees", points_approx: 100400, filename: "hillside_campus_100k.ply" },
  { id: "bridge_valley_90k", name: "[Civil / Infra] Valley & Bridge", description: "River gorge terrain, multi-pier bridge & buildings", points_approx: 90100, filename: "bridge_valley_90k.ply" },
  { id: "industrial_plant_90k", name: "[Industrial] Refinery & Tanks", description: "Storage tanks, pipe rack, plant buildings & stack", points_approx: 90400, filename: "industrial_plant_90k.ply" },
  { id: "medieval_castle_110k", name: "[Architecture] Medieval Castle", description: "Curtain walls, 4 turrets, gatehouse & keep", points_approx: 110000, filename: "medieval_castle_110k.ply" },
  { id: "wind_farm_ridge_100k", name: "[Energy / Terrain] Wind Farm Ridge", description: "Mountain ridge with 5 rotor wind turbines & substation", points_approx: 100400, filename: "wind_farm_ridge_100k.ply" },
  { id: "coastal_lighthouse_100k", name: "[Coastal / Landmark] Cliff Lighthouse", description: "Steep coastal cliff, lighthouse, cottage & pier dock", points_approx: 100100, filename: "coastal_lighthouse_100k.ply" },
  { id: "spiral_amphitheater_100k", name: "[Civic / Structure] Tiered Amphitheater", description: "6 stepped tiers, stage, backdrop & colonnade pillars", points_approx: 100000, filename: "spiral_amphitheater_100k.ply" },
  { id: "metropolis_skyline_500k", name: "[Urban LiDAR] Metropolis Skyline", description: "500k-pt river city, 15 towers, bridge, stadium & spire", points_approx: 500000, filename: "metropolis_skyline_500k.ply" },
  { id: "terrain_patch", name: "[LiDAR Map] Terrain Elevation", description: "Synthetic LiDAR terrain surface with hills", points_approx: 122500, filename: "terrain_patch.ply" },
  { id: "wave_ripple_62k", name: "[Bathymetry] Wave Ripple", description: "Damped radial wave surface grid", points_approx: 62500, filename: "wave_ripple_62k.ply" },
  { id: "industrial_pipe_60k", name: "[Mechanical] Flanged Pipe", description: "Industrial flanged pipe assembly", points_approx: 60000, filename: "industrial_pipe_60k.ply" },
  { id: "double_helix_60k", name: "[Molecular] Double Helix", description: "Twin spiral molecular scan", points_approx: 60000, filename: "double_helix_60k.ply" },
  { id: "trefoil_knot_60k", name: "[Topology] Trefoil Knot", description: "Dense 3D knotted tube surface", points_approx: 60000, filename: "trefoil_knot_60k.ply" },
  { id: "torus_ring", name: "[Primitive] Torus Ring", description: "Donut-shaped scan", points_approx: 120000, filename: "torus_ring.ply" },
  { id: "noisy_sphere", name: "[Calibration] Noisy Sphere", description: "Unit sphere with sensor noise", points_approx: 120000, filename: "noisy_sphere.ply" },
];

export default function App() {
  const [samples, setSamples] = useState<SampleDataset[]>(FALLBACK_SAMPLES);
  const [selectedSampleId, setSelectedSampleId] = useState<string>(FALLBACK_SAMPLES[0].id);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("mesh");
  const [file, setFile] = useState<File | null>(null);
  const [params, setParams] = useState<ProcessingParams>(DEFAULT_PARAMS);
  const [job, setJob] = useState<JobResponse | null>(null);
  const [inspection, setInspection] = useState<ScanInspection | null>(null);
  const [icpResult, setIcpResult] = useState<IcpResponse | null>(null);
  const [runningIcp, setRunningIcp] = useState(false);
  const [pointToPlane, setPointToPlane] = useState(true);
  const [history, setHistory] = useState<RunHistoryItem[]>([]);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [localMeshUrl, setLocalMeshUrl] = useState<string | null>(null);
  const [localMeshFormat, setLocalMeshFormat] = useState<ExportFormat>("glb");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingSamples, setLoadingSamples] = useState(true);
  const [resetCameraNonce, setResetCameraNonce] = useState(0);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const [viewer, setViewer] = useState<ViewerSettings>({
    viewMode: "before",
    wireframe: false,
    autoRotate: false,
    showGrid: true,
    showAxes: false,
    background: "slate",
    pointSize: 0.006,
    lightIntensity: 1.3,
  });

  useEffect(() => {
    fetchSamples()
      .then((list) => {
        setSamples(list);
        if (list.length > 0) setSelectedSampleId(list[0].id);
      })
      .catch(() => {
        // Backend may not be running yet
      })
      .finally(() => setLoadingSamples(false));
  }, []);

  useEffect(() => {
    if (file || !selectedSampleId) {
      setInspection(null);
      return;
    }
    let cancelled = false;
    inspectSample(selectedSampleId)
      .then((data) => {
        if (!cancelled) setInspection(data);
      })
      .catch(() => {
        if (!cancelled) setInspection(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSampleId, file]);

  useEffect(() => {
    if (!job || job.status === "completed" || job.status === "failed") return;
    const timer = setInterval(async () => {
      try {
        const updated = await fetchJobStatus(job.job_id);
        setJob(updated);
        if (updated.status === "completed") {
          setViewer((prev) => ({ ...prev, viewMode: "after" }));
          if (updated.inspection) setInspection(updated.inspection);
          if (updated.metrics) {
            const metrics = updated.metrics;
            setHistory((prev) => [
              {
                id: updated.job_id,
                filename: updated.filename,
                method: updated.params.method,
                voxel_size: updated.params.voxel_size,
                cleaned_points: metrics.cleaned_points,
                mesh_triangles: metrics.mesh_triangles,
                processing_time_sec: metrics.processing_time_sec,
              },
              ...prev.slice(0, 4),
            ]);
          }
        }
        if (updated.status === "failed" && updated.error) {
          setError(updated.error);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Polling failed");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [job]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [exportMenuOpen]);

  const handleSubmit = async () => {
    if (!file && !selectedSampleId) return;
    setError(null);
    if (localMeshUrl) {
      URL.revokeObjectURL(localMeshUrl);
      setLocalMeshUrl(null);
    }
    setSubmitting(true);
    try {
      const created = file
        ? await submitReconstructionJob(file, params)
        : await submitSampleJob(selectedSampleId, params);
      setJob(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunIcp = async () => {
    if (!selectedSampleId) return;
    setError(null);
    setRunningIcp(true);
    try {
      const res = await runSampleIcp(selectedSampleId, pointToPlane);
      setIcpResult(res);
      setViewer((prev) => ({ ...prev, viewMode: "icp" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "ICP failed");
    } finally {
      setRunningIcp(false);
    }
  };

  const selectedSample = samples.find((s) => s.id === selectedSampleId) ?? null;
  const rawUrl = !file && selectedSampleId ? getSampleFileUrl(selectedSampleId) : null;
  const rawFilename = file ? file.name : selectedSample?.filename ?? null;
  const cleanedUrl = job?.status === "completed" ? getCleanedCloudUrl(job.job_id) : null;

  const meshUrl =
    localMeshUrl ??
    (job?.status === "completed" ? getDownloadUrl(job.job_id, "glb") : null);
  const meshFormat = localMeshUrl ? localMeshFormat : "glb";
  const canExport = job?.status === "completed";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>Scan-to-3D Reconstruction Studio</h1>
          <p>Point-cloud inspection, ICP alignment, cleaning &amp; surface mesh reconstruction</p>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="btn"
            onClick={() => setResetCameraNonce((n) => n + 1)}
          >
            Reset Camera
          </button>
          <div className="export-dropdown" ref={exportMenuRef}>
            <button
              type="button"
              className="btn primary"
              disabled={!canExport}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              onClick={() => setExportMenuOpen((prev) => !prev)}
            >
              Export ▾
            </button>
            {exportMenuOpen && canExport && job && (
              <div className="export-menu" role="menu">
                {(
                  [
                    { format: "glb", label: "GLB", hint: "Web 3D / glTF binary" },
                    { format: "ply", label: "PLY", hint: "Polygon mesh + vertex colors" },
                    { format: "obj", label: "OBJ", hint: "Wavefront universal CAD" },
                  ] as const
                ).map((item) => (
                  <a
                    key={item.format}
                    className="export-menu-item"
                    role="menuitem"
                    href={getDownloadUrl(job.job_id, item.format)}
                    download
                    onClick={() => setExportMenuOpen(false)}
                  >
                    <strong>.{item.label}</strong>
                    <span>{item.hint}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="studio-layout">
        <aside className="sidebar">
          <section className="card compact-card">
            <div className="field">
              <div className="field-label">
                <label htmlFor="sample-select">
                  Input Scan ({samples.length} models)
                </label>
                {loadingSamples && <span className="spinner-sm" aria-label="Loading samples" />}
              </div>
              <SampleSelect
                id="sample-select"
                samples={samples}
                selectedId={selectedSampleId}
                onSelect={(sampleId) => {
                  setSelectedSampleId(sampleId);
                  setFile(null);
                  setJob(null);
                  setIcpResult(null);
                  if (localMeshUrl) {
                    URL.revokeObjectURL(localMeshUrl);
                    setLocalMeshUrl(null);
                  }
                  setViewer((prev) => ({ ...prev, viewMode: "before" }));
                }}
              />
            </div>

            <div className="input-row">
              <label className="dropzone compact-drop" htmlFor="file-upload">
                <input
                  id="file-upload"
                  name="file-upload"
                  type="file"
                  accept=".ply,.pcd"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setJob(null);
                    setIcpResult(null);
                    setViewer((prev) => ({ ...prev, viewMode: "before" }));
                  }}
                />
                <span>{file ? file.name : "Upload .PLY / .PCD"}</span>
              </label>
              {inspection && (
                <div className="inspect-pills" title={`Bounds: ${inspection.dimensions.join(" × ")}`}>
                  <span>{inspection.point_count.toLocaleString()} pts</span>
                  <span>{inspection.has_colors ? "RGB" : "Mono"}</span>
                  <span>{inspection.dimensions.map((d) => d.toFixed(1)).join("×")}</span>
                </div>
              )}
            </div>
          </section>

          <div className="sidebar-tabs" role="tablist" aria-label="Studio Controls">
            <button
              type="button"
              role="tab"
              aria-selected={sidebarTab === "mesh"}
              className={`stab-btn ${sidebarTab === "mesh" ? "active" : ""}`}
              onClick={() => setSidebarTab("mesh")}
            >
              Mesh Pipeline
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sidebarTab === "view"}
              className={`stab-btn ${sidebarTab === "view" ? "active" : ""}`}
              onClick={() => setSidebarTab("view")}
            >
              Viewer
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sidebarTab === "icp"}
              className={`stab-btn ${sidebarTab === "icp" ? "active" : ""}`}
              onClick={() => setSidebarTab("icp")}
            >
              ICP Align
            </button>
          </div>

          {sidebarTab === "mesh" && (
            <section className="card compact-card">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="reconstruction-method">Method</label>
                  <InfoTooltip
                    title="Reconstruction Method"
                    layman="Chooses how the dots are stitched into a solid 3D surface."
                    technical="Poisson solves an implicit 3D PDE (watertight); Ball Pivoting rolls a virtual sphere across points; Alpha Shapes carves a Delaunay complex by radius."
                    tradeoff="Poisson fills small holes smoothly; Ball Pivoting preserves exact scan points; Alpha Shapes captures concave shells cleanly when alpha fits point spacing."
                  />
                </div>
                <select
                  id="reconstruction-method"
                  name="reconstruction-method"
                  value={params.method}
                  onChange={(e) =>
                    setParams({ ...params, method: e.target.value as ReconstructionMethod })
                  }
                >
                  <option value="poisson">Poisson Surface</option>
                  <option value="ball_pivoting">Ball Pivoting</option>
                  <option value="alpha_shapes">Alpha Shapes</option>
                </select>
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="voxel-size">Voxel Size ({params.voxel_size})</label>
                  <InfoTooltip
                    title="Voxel Size"
                    layman="Controls how much the point cloud is thinned out before building the mesh."
                    technical="3D voxel grid cell size (on a 2.0-unit normalized scan); points inside each voxel are averaged into one representative point."
                    tradeoff="Smaller values keep fine surface detail but increase memory & processing time; larger values run much faster and reduce noise but blur sharp features."
                  />
                </div>
                <input
                  id="voxel-size"
                  type="range"
                  min="0.004"
                  max="0.1"
                  step="0.002"
                  value={params.voxel_size}
                  onChange={(e) =>
                    setParams({ ...params, voxel_size: Number(e.target.value) })
                  }
                />
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="outlier-ratio">Outlier Std Ratio ({params.std_ratio})</label>
                  <InfoTooltip
                    title="Outlier Std Ratio"
                    layman="Decides how aggressively stray floating noise dots are deleted."
                    technical="Statistical Outlier Removal threshold: points whose mean distance to k nearest neighbors exceeds mean + (std_ratio × σ) are discarded."
                    tradeoff="Lower ratio removes more sensor noise/artifacts (cleaner surface) at the risk of trimming thin edges; higher ratio keeps more edge points but may leave stray bumps."
                  />
                </div>
                <input
                  id="outlier-ratio"
                  type="range"
                  min="0.5"
                  max="4.0"
                  step="0.1"
                  value={params.std_ratio}
                  onChange={(e) =>
                    setParams({ ...params, std_ratio: Number(e.target.value) })
                  }
                />
              </div>

              {params.method === "poisson" && (
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="poisson-depth">Poisson Depth ({params.poisson_depth})</label>
                    <InfoTooltip
                      title="Poisson Octree Depth"
                      layman="Sets the resolution / sharpness of the reconstructed 3D surface."
                      technical="Maximum octree depth (2^d grid resolution) used by Screened Poisson Surface Reconstruction."
                      tradeoff="Higher depth (9–11) captures fine geometry but increases triangle count, RAM, and runtime exponentially; lower depth (5–7) is fast and smooth."
                    />
                  </div>
                  <input
                    id="poisson-depth"
                    type="range"
                    min="5"
                    max="11"
                    step="1"
                    value={params.poisson_depth}
                    onChange={(e) =>
                      setParams({ ...params, poisson_depth: Number(e.target.value) })
                    }
                  />
                </div>
              )}

              {params.method === "alpha_shapes" && (
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="alpha-radius">Alpha Radius ({params.alpha})</label>
                    <InfoTooltip
                      title="Alpha Shapes Radius"
                      layman="Controls how tightly the surface wraps around cavities and gaps."
                      technical="Circumradius threshold α for filtering 3D Delaunay tetrahedra in Edelsbrunner's Alpha Shape algorithm."
                      tradeoff="Smaller alpha reveals concavities and holes (risking fragmentation); larger alpha bridges gaps toward the convex hull."
                    />
                  </div>
                  <input
                    id="alpha-radius"
                    type="range"
                    min="0.04"
                    max="0.4"
                    step="0.02"
                    value={params.alpha}
                    onChange={(e) =>
                      setParams({ ...params, alpha: Number(e.target.value) })
                    }
                  />
                </div>
              )}

              <div className="field">
                <div className="field-label">
                  <label htmlFor="smooth-iter">Smoothing ({params.smooth_iterations})</label>
                  <InfoTooltip
                    title="Smoothing Iterations"
                    layman="Polishes rough or bumpy triangles into a smoother skin."
                    technical="Number of Laplacian smoothing passes moving each vertex toward the average position of its 1-ring neighbors."
                    tradeoff="More iterations reduce scan noise and stair-stepping but gradually shrink volume and soften crisp corners; 0 preserves raw geometry."
                  />
                </div>
                <input
                  id="smooth-iter"
                  type="range"
                  min="0"
                  max="10"
                  step="1"
                  value={params.smooth_iterations}
                  onChange={(e) =>
                    setParams({ ...params, smooth_iterations: Number(e.target.value) })
                  }
                />
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="decimate-target">
                    Decimate ({params.decimate_target_triangles === 0 ? "Off" : params.decimate_target_triangles})
                  </label>
                  <InfoTooltip
                    title="Decimate Target Triangles"
                    layman="Shrinks file size by reducing the number of triangles while keeping the shape."
                    technical="Quadric Error Metric (QEM) edge-collapse mesh simplification down to the target triangle budget (0 disables decimation)."
                    tradeoff="Lower targets produce tiny, web-friendly files and fast rendering at the cost of fine surface detail; Off keeps full reconstructed fidelity."
                  />
                </div>
                <input
                  id="decimate-target"
                  type="range"
                  min="0"
                  max="20000"
                  step="1000"
                  value={params.decimate_target_triangles}
                  onChange={(e) =>
                    setParams({ ...params, decimate_target_triangles: Number(e.target.value) })
                  }
                />
              </div>

              <button
                className="btn primary full btn-with-spinner"
                disabled={
                  (!file && !selectedSampleId) ||
                  submitting ||
                  job?.status === "pending" ||
                  job?.status === "processing"
                }
                onClick={handleSubmit}
              >
                {(submitting || job?.status === "pending" || job?.status === "processing") && (
                  <span className="spinner-sm light" aria-hidden="true" />
                )}
                <span>
                  {job?.status === "processing" || job?.status === "pending"
                    ? "Reconstructing..."
                    : submitting
                    ? "Uploading..."
                    : "Run Reconstruction"}
                </span>
              </button>

              {error && <div className="error-banner">{error}</div>}
            </section>
          )}

          {sidebarTab === "view" && (
            <section className="card compact-card">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="view-mode">View Mode</label>
                  <InfoTooltip
                    title="View Mode"
                    layman="Switches between raw scan dots, cleaned dots, reconstructed mesh, overlay, or ICP alignment."
                    technical="Toggles visibility across raw THREE.Points, cleaned/downsampled THREE.Points, reconstructed THREE.Mesh, or ICP registration clouds."
                    tradeoff="Cleaned view verifies outlier removal; Overlay checks mesh fit; ICP view compares amber offset vs green aligned cloud."
                  />
                </div>
                <select
                  id="view-mode"
                  name="view-mode"
                  value={viewer.viewMode}
                  onChange={(e) =>
                    setViewer({ ...viewer, viewMode: e.target.value as ViewMode })
                  }
                >
                  <option value="before">Raw Point Cloud</option>
                  <option value="cleaned" disabled={!cleanedUrl}>
                    Cleaned Point Cloud
                  </option>
                  <option value="after">Reconstructed Mesh</option>
                  <option value="overlay">Overlay (Before + After)</option>
                  <option value="icp" disabled={!icpResult}>
                    ICP Alignment (Amber → Green)
                  </option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="scene-bg">Scene Background</label>
                <select
                  id="scene-bg"
                  name="scene-bg"
                  value={viewer.background}
                  onChange={(e) =>
                    setViewer({ ...viewer, background: e.target.value as BackgroundTheme })
                  }
                >
                  <option value="slate">Dark Slate</option>
                  <option value="midnight">Deep Midnight</option>
                  <option value="light">Light Studio</option>
                </select>
              </div>

              <div className="toggle-grid">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={viewer.wireframe}
                    onChange={(e) => setViewer({ ...viewer, wireframe: e.target.checked })}
                  />
                  <span>Wireframe</span>
                </label>

                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={viewer.autoRotate}
                    onChange={(e) => setViewer({ ...viewer, autoRotate: e.target.checked })}
                  />
                  <span>Auto-Rotate</span>
                </label>

                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={viewer.showGrid}
                    onChange={(e) => setViewer({ ...viewer, showGrid: e.target.checked })}
                  />
                  <span>Show Grid</span>
                </label>

                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={viewer.showAxes}
                    onChange={(e) => setViewer({ ...viewer, showAxes: e.target.checked })}
                  />
                  <span>Show Axes</span>
                </label>
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="point-size">Point Size ({viewer.pointSize})</label>
                  <InfoTooltip
                    title="Point Size"
                    layman="Makes the raw scan dots look bigger or smaller on screen."
                    technical="Sets THREE.PointsMaterial.size in world units for point-cloud layers."
                    tradeoff="Larger points make sparse scans look fuller; smaller points reveal crisp detail on dense 50k+ scans."
                  />
                </div>
                <input
                  id="point-size"
                  type="range"
                  min="0.002"
                  max="0.05"
                  step="0.002"
                  value={viewer.pointSize}
                  onChange={(e) =>
                    setViewer({ ...viewer, pointSize: Number(e.target.value) })
                  }
                />
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="light-intensity">Light Intensity ({viewer.lightIntensity})</label>
                  <InfoTooltip
                    title="Light Intensity"
                    layman="Adjusts the brightness of the studio lights on the 3D mesh."
                    technical="Scales HemisphereLight and key/fill DirectionalLight intensities in the Three.js scene."
                    tradeoff="Higher values brighten deep crevices and dark materials; lower values prevent highlight washout on bright surfaces."
                  />
                </div>
                <input
                  id="light-intensity"
                  type="range"
                  min="0.2"
                  max="2.5"
                  step="0.1"
                  value={viewer.lightIntensity}
                  onChange={(e) =>
                    setViewer({ ...viewer, lightIntensity: Number(e.target.value) })
                  }
                />
              </div>

              <label className="dropzone compact-drop" htmlFor="inspect-exported-file">
                <input
                  id="inspect-exported-file"
                  name="inspect-exported-file"
                  type="file"
                  accept=".glb,.obj,.ply"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (!picked) return;
                    if (localMeshUrl) URL.revokeObjectURL(localMeshUrl);
                    const ext = picked.name.split(".").pop()?.toLowerCase();
                    const fmt: ExportFormat = ext === "obj" ? "obj" : ext === "ply" ? "ply" : "glb";
                    setLocalMeshUrl(URL.createObjectURL(picked));
                    setLocalMeshFormat(fmt);
                    setViewer((prev) => ({ ...prev, viewMode: "after" }));
                  }}
                />
                <span>Inspect Downloaded .GLB / .OBJ / .PLY</span>
              </label>
            </section>
          )}

          {sidebarTab === "icp" && (
            <section className="card compact-card">
              <div className="field-label">
                <label className="checkbox-row" htmlFor="icp-p2p">
                  <input
                    id="icp-p2p"
                    type="checkbox"
                    checked={pointToPlane}
                    onChange={(e) => setPointToPlane(e.target.checked)}
                  />
                  <span>Point-to-Plane ICP</span>
                </label>
                <InfoTooltip
                  title="ICP Registration"
                  layman="Aligns a rotated/shifted scan back onto the reference scan."
                  technical="Iterative Closest Point minimizes point-to-plane (or point-to-point) correspondence distances to recover a 4×4 rigid transform."
                  tradeoff="Point-to-plane converges faster on smooth surfaces when normals are available; Point-to-point needs no normals but takes more iterations."
                />
              </div>
              <button
                type="button"
                className="btn primary full btn-with-spinner"
                disabled={!selectedSampleId || Boolean(file) || runningIcp}
                onClick={handleRunIcp}
              >
                {runningIcp && <span className="spinner-sm light" aria-hidden="true" />}
                <span>{runningIcp ? "Aligning..." : "Run ICP Alignment Demo"}</span>
              </button>
              {icpResult && (
                <div className="inspect-box">
                  <div>
                    <span>Fitness</span>
                    <strong>{(icpResult.fitness * 100).toFixed(1)}%</strong>
                  </div>
                  <div>
                    <span>Inlier RMSE</span>
                    <strong>{icpResult.inlier_rmse}</strong>
                  </div>
                </div>
              )}
              {error && <div className="error-banner">{error}</div>}
            </section>
          )}
        </aside>

        <main className="workspace">
          <ThreeViewer
            rawFile={file}
            rawUrl={rawUrl}
            rawFilename={rawFilename}
            cleanedUrl={cleanedUrl}
            icpMisalignedUrl={icpResult?.misaligned_url ?? null}
            icpAlignedUrl={icpResult?.aligned_url ?? null}
            meshUrl={meshUrl}
            meshFormat={meshFormat}
            settings={viewer}
            resetCameraNonce={resetCameraNonce}
            isReconstructing={
              submitting || runningIcp || job?.status === "pending" || job?.status === "processing"
            }
            reconstructLabel={
              runningIcp
                ? "Running ICP registration…"
                : submitting
                ? "Uploading point cloud…"
                : `Reconstructing ${rawFilename ?? "scan"} via ${params.method.replace("_", " ")}…`
            }
          />
          <MetricsDashboard metrics={job?.metrics} />
          {history.length > 0 && (
            <div className="history-bar">
              <span className="history-title">Recent Runs</span>
              <div className="history-items">
                {history.map((h) => (
                  <span key={h.id} className="history-chip">
                    {h.filename} · {h.method} · v={h.voxel_size} ·{" "}
                    {h.mesh_triangles.toLocaleString()} tris · {h.processing_time_sec}s
                  </span>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
