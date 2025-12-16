import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { PCDLoader } from "three/examples/jsm/loaders/PCDLoader.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import type { BackgroundTheme, ExportFormat, ViewerSettings } from "../types";

interface ThreeViewerProps {
  rawFile: File | null;
  rawUrl: string | null;
  rawFilename: string | null;
  cleanedUrl: string | null;
  icpMisalignedUrl: string | null;
  icpAlignedUrl: string | null;
  meshUrl: string | null;
  meshFormat: ExportFormat;
  settings: ViewerSettings;
  resetCameraNonce: number;
  isReconstructing?: boolean;
  reconstructLabel?: string;
}

const BG_COLORS: Record<BackgroundTheme, string> = {
  slate: "#0f172a",
  midnight: "#020617",
  light: "#e2e8f0",
};

function hasNonZeroColors(geometry: THREE.BufferGeometry): boolean {
  const attr = geometry.getAttribute("color");
  if (!attr) return false;
  const arr = attr.array as ArrayLike<number>;
  const step = Math.max(1, Math.floor(arr.length / 300));
  for (let i = 0; i < arr.length; i += step) {
    if (arr[i] > 0.001) return true;
  }
  return false;
}

function normalizeAndCenterGeometry(geometry: THREE.BufferGeometry, targetExtent = 2.2): void {
  geometry.computeBoundingBox();
  geometry.center();
  if (geometry.boundingBox) {
    const size = new THREE.Vector3();
    geometry.boundingBox.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 1e-6);
    const scale = targetExtent / maxDim;
    geometry.scale(scale, scale, scale);
  }
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    }
  });
}

export function ThreeViewer({
  rawFile,
  rawUrl,
  rawFilename,
  cleanedUrl,
  icpMisalignedUrl,
  icpAlignedUrl,
  meshUrl,
  meshFormat,
  settings,
  resetCameraNonce,
  isReconstructing = false,
  reconstructLabel,
}: ThreeViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const axesRef = useRef<THREE.AxesHelper | null>(null);
  const pointsRef = useRef<THREE.Points | null>(null);
  const cleanedPointsRef = useRef<THREE.Points | null>(null);
  const icpGroupRef = useRef<THREE.Group | null>(null);
  const meshGroupRef = useRef<THREE.Group | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const settingsRef = useRef<ViewerSettings>(settings);
  settingsRef.current = settings;

  const [loadingRaw, setLoadingRaw] = useState(false);
  const [loadingMesh, setLoadingMesh] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG_COLORS[settingsRef.current.background]);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.01,
      500
    );
    camera.position.set(2.4, 1.7, 2.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controlsRef.current = controls;

    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, settings.lightIntensity * 0.75);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const keyLight = new THREE.DirectionalLight(0xffffff, settings.lightIntensity);
    keyLight.position.set(4, 6, 4);
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const fillLight = new THREE.DirectionalLight(0xcbd5e1, settings.lightIntensity * 0.5);
    fillLight.position.set(-4, -2, -4);
    scene.add(fillLight);
    fillLightRef.current = fillLight;

    const grid = new THREE.GridHelper(6, 12, 0x334155, 0x1e293b);
    grid.position.y = -1.15;
    grid.visible = settingsRef.current.showGrid;
    scene.add(grid);
    gridRef.current = grid;

    const axes = new THREE.AxesHelper(1.5);
    axes.visible = settingsRef.current.showAxes;
    scene.add(axes);
    axesRef.current = axes;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Reset camera when requested
  useEffect(() => {
    if (resetCameraNonce === 0) return;
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(2.4, 1.7, 2.8);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [resetCameraNonce]);

  // Load raw point cloud
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;

    if (pointsRef.current) {
      scene.remove(pointsRef.current);
      pointsRef.current.geometry.dispose();
      (pointsRef.current.material as THREE.Material).dispose();
      pointsRef.current = null;
    }

    let objectUrl: string | null = null;
    let targetUrl: string | null = null;
    const nameLower = (rawFile?.name ?? rawFilename ?? "").toLowerCase();

    if (rawFile) {
      objectUrl = URL.createObjectURL(rawFile);
      targetUrl = objectUrl;
    } else if (rawUrl) {
      targetUrl = rawUrl;
    }

    if (!targetUrl) {
      setLoadingRaw(false);
      return;
    }

    setLoadingRaw(true);

    const attachPoints = (geometry: THREE.BufferGeometry) => {
      if (cancelled) {
        geometry.dispose();
        return;
      }
      normalizeAndCenterGeometry(geometry, 2.2);
      const useVertexColors = hasNonZeroColors(geometry);
      const cur = settingsRef.current;
      const material = new THREE.PointsMaterial({
        size: cur.pointSize,
        color: useVertexColors ? 0xffffff : 0x38bdf8,
        vertexColors: useVertexColors,
      });
      const points = new THREE.Points(geometry, material);
      points.visible =
        cur.viewMode === "before" || cur.viewMode === "overlay" || cur.viewMode === "icp";
      pointsRef.current = points;
      scene.add(points);
      setLoadingRaw(false);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };

    if (nameLower.endsWith(".pcd")) {
      const loader = new PCDLoader();
      loader.load(
        targetUrl,
        (points) => attachPoints(points.geometry),
        undefined,
        () => {
          if (!cancelled) setLoadingRaw(false);
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        }
      );
    } else {
      const loader = new PLYLoader();
      loader.load(
        targetUrl,
        (geometry) => attachPoints(geometry),
        undefined,
        () => {
          if (!cancelled) setLoadingRaw(false);
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        }
      );
    }

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [rawFile, rawUrl, rawFilename]);

  // Load cleaned point cloud
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;

    if (cleanedPointsRef.current) {
      scene.remove(cleanedPointsRef.current);
      cleanedPointsRef.current.geometry.dispose();
      (cleanedPointsRef.current.material as THREE.Material).dispose();
      cleanedPointsRef.current = null;
    }

    if (!cleanedUrl) return;

    const loader = new PLYLoader();
    loader.load(cleanedUrl, (geometry) => {
      if (cancelled) {
        geometry.dispose();
        return;
      }
      normalizeAndCenterGeometry(geometry, 2.2);
      const cur = settingsRef.current;
      const material = new THREE.PointsMaterial({
        size: cur.pointSize,
        color: 0x34d399,
      });
      const points = new THREE.Points(geometry, material);
      points.visible = cur.viewMode === "cleaned";
      cleanedPointsRef.current = points;
      scene.add(points);
    });

    return () => {
      cancelled = true;
    };
  }, [cleanedUrl]);

  // Load ICP clouds (misaligned amber + aligned emerald)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;

    if (icpGroupRef.current) {
      scene.remove(icpGroupRef.current);
      disposeGroup(icpGroupRef.current);
      icpGroupRef.current = null;
    }

    if (!icpMisalignedUrl || !icpAlignedUrl) return;

    const group = new THREE.Group();
    const loader = new PLYLoader();
    let loaded = 0;

    const onCloudLoaded = (geometry: THREE.BufferGeometry, colorHex: number) => {
      if (cancelled) {
        geometry.dispose();
        return;
      }
      const mat = new THREE.PointsMaterial({
        size: settingsRef.current.pointSize * 1.2,
        color: colorHex,
      });
      group.add(new THREE.Points(geometry, mat));
      loaded += 1;
      if (loaded === 2) {
        group.visible = settingsRef.current.viewMode === "icp";
        icpGroupRef.current = group;
        scene.add(group);
      }
    };

    loader.load(icpMisalignedUrl, (g) => onCloudLoaded(g, 0xf59e0b));
    loader.load(icpAlignedUrl, (g) => onCloudLoaded(g, 0x22c55e));

    return () => {
      cancelled = true;
    };
  }, [icpMisalignedUrl, icpAlignedUrl]);

  // Load reconstructed mesh
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;

    if (meshGroupRef.current) {
      scene.remove(meshGroupRef.current);
      disposeGroup(meshGroupRef.current);
      meshGroupRef.current = null;
    }

    if (!meshUrl) {
      setLoadingMesh(false);
      return;
    }

    setLoadingMesh(true);

    const attachGroup = (group: THREE.Group) => {
      if (cancelled) {
        disposeGroup(group);
        return;
      }
      const box = new THREE.Box3().setFromObject(group);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 1e-6);
      const scale = 2.2 / maxDim;
      group.position.sub(center);
      group.scale.multiplyScalar(scale);
      group.position.multiplyScalar(scale);

      const cur = settingsRef.current;
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (mat) {
            mat.side = THREE.DoubleSide;
            mat.wireframe = cur.wireframe;
          }
        }
      });
      group.visible = cur.viewMode === "after" || cur.viewMode === "overlay";
      meshGroupRef.current = group;
      scene.add(group);
      setLoadingMesh(false);
    };

    const onMeshError = () => {
      if (!cancelled) setLoadingMesh(false);
    };

    if (meshFormat === "glb") {
      const loader = new GLTFLoader();
      loader.load(
        meshUrl,
        (gltf) => {
          gltf.scene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              const mat = mesh.material as THREE.MeshStandardMaterial;
              if (mat) {
                mat.roughness = 0.55;
                mat.metalness = 0.05;
                mat.side = THREE.DoubleSide;
              }
            }
          });
          attachGroup(gltf.scene);
        },
        undefined,
        onMeshError
      );
    } else if (meshFormat === "obj") {
      const loader = new OBJLoader();
      loader.load(
        meshUrl,
        (obj) => {
          obj.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              (child as THREE.Mesh).material = new THREE.MeshStandardMaterial({
                color: 0x94a3b8,
                roughness: 0.55,
                metalness: 0.05,
                side: THREE.DoubleSide,
              });
            }
          });
          attachGroup(obj);
        },
        undefined,
        onMeshError
      );
    } else if (meshFormat === "ply") {
      const loader = new PLYLoader();
      loader.load(
        meshUrl,
        (geometry) => {
          geometry.computeVertexNormals();
          const useVertexColors = hasNonZeroColors(geometry);
          const mat = new THREE.MeshStandardMaterial({
            color: useVertexColors ? 0xffffff : 0x94a3b8,
            vertexColors: useVertexColors,
            roughness: 0.55,
            metalness: 0.05,
            side: THREE.DoubleSide,
          });
          const mesh = new THREE.Mesh(geometry, mat);
          const group = new THREE.Group();
          group.add(mesh);
          attachGroup(group);
        },
        undefined,
        onMeshError
      );
    }

    return () => {
      cancelled = true;
    };
  }, [meshUrl, meshFormat]);

  // Apply viewer settings
  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(BG_COLORS[settings.background]);
    }
    if (gridRef.current) {
      gridRef.current.visible = settings.showGrid;
    }
    if (axesRef.current) {
      axesRef.current.visible = settings.showAxes;
    }
    if (controlsRef.current) {
      controlsRef.current.autoRotate = settings.autoRotate;
      controlsRef.current.autoRotateSpeed = 1.5;
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = settings.lightIntensity * 0.75;
    }
    if (keyLightRef.current) {
      keyLightRef.current.intensity = settings.lightIntensity;
    }
    if (fillLightRef.current) {
      fillLightRef.current.intensity = settings.lightIntensity * 0.5;
    }
    if (pointsRef.current) {
      pointsRef.current.visible =
        settings.viewMode === "before" ||
        settings.viewMode === "overlay" ||
        settings.viewMode === "icp";
      const mat = pointsRef.current.material as THREE.PointsMaterial;
      mat.size = settings.pointSize;
    }
    if (cleanedPointsRef.current) {
      cleanedPointsRef.current.visible = settings.viewMode === "cleaned";
      const mat = cleanedPointsRef.current.material as THREE.PointsMaterial;
      mat.size = settings.pointSize;
    }
    if (icpGroupRef.current) {
      icpGroupRef.current.visible = settings.viewMode === "icp";
      icpGroupRef.current.traverse((obj) => {
        const pts = obj as THREE.Points;
        if (pts.isPoints) {
          (pts.material as THREE.PointsMaterial).size = settings.pointSize * 1.2;
        }
      });
    }
    if (meshGroupRef.current) {
      meshGroupRef.current.visible =
        settings.viewMode === "after" || settings.viewMode === "overlay";
      meshGroupRef.current.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (mat) {
            mat.wireframe = settings.wireframe;
          }
        }
      });
    }
  }, [settings]);

  const busy = isReconstructing || loadingRaw || loadingMesh;
  const overlayText = isReconstructing
    ? reconstructLabel || "Reconstructing 3D mesh…"
    : loadingMesh
    ? `Loading .${meshFormat.toUpperCase()} mesh…`
    : "Loading point cloud…";

  return (
    <div className="viewer-stage">
      <div ref={containerRef} className="viewer-canvas" />
      {busy && (
        <div className="viewer-overlay" role="status" aria-live="polite">
          <div className="spinner-ring" />
          <div className="viewer-overlay-text">{overlayText}</div>
        </div>
      )}
    </div>
  );
}
