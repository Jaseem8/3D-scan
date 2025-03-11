import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import type { ViewerSettings } from "../types";

interface ThreeViewerProps {
  rawFile: File | null;
  meshUrl: string | null;
  settings: ViewerSettings;
}

export function ThreeViewer({ rawFile, meshUrl, settings }: ThreeViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const pointsRef = useRef<THREE.Points | null>(null);
  const meshGroupRef = useRef<THREE.Group | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0f172a");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.01,
      500
    );
    camera.position.set(2.2, 1.6, 2.6);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, settings.lightIntensity);
    dirLight.position.set(4, 6, 4);
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    const grid = new THREE.GridHelper(6, 12, 0x334155, 0x1e293b);
    scene.add(grid);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(container.clientHeight, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Load raw point cloud when file changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (pointsRef.current) {
      scene.remove(pointsRef.current);
      pointsRef.current.geometry.dispose();
      pointsRef.current = null;
    }

    if (!rawFile || !rawFile.name.toLowerCase().endsWith(".ply")) return;

    const loader = new PLYLoader();
    const url = URL.createObjectURL(rawFile);
    loader.load(
      url,
      (geometry) => {
        geometry.computeBoundingBox();
        geometry.center();
        const material = new THREE.PointsMaterial({
          size: settings.pointSize,
          color: 0x38bdf8,
          vertexColors: geometry.hasAttribute("color"),
        });
        const points = new THREE.Points(geometry, material);
        pointsRef.current = points;
        scene.add(points);
        URL.revokeObjectURL(url);
      },
      undefined,
      () => URL.revokeObjectURL(url)
    );
  }, [rawFile]);

  // Load reconstructed mesh when meshUrl changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (meshGroupRef.current) {
      scene.remove(meshGroupRef.current);
      meshGroupRef.current = null;
    }

    if (!meshUrl) return;

    const loader = new GLTFLoader();
    loader.load(meshUrl, (gltf) => {
      const group = gltf.scene;
      const box = new THREE.Box3().setFromObject(group);
      const center = box.getCenter(new THREE.Vector3());
      group.position.sub(center);
      meshGroupRef.current = group;
      scene.add(group);
    });
  }, [meshUrl]);

  // Apply viewer settings
  useEffect(() => {
    if (dirLightRef.current) {
      dirLightRef.current.intensity = settings.lightIntensity;
    }
    if (pointsRef.current) {
      pointsRef.current.visible =
        settings.viewMode === "before" || settings.viewMode === "overlay";
      const mat = pointsRef.current.material as THREE.PointsMaterial;
      mat.size = settings.pointSize;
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

  return <div ref={containerRef} className="viewer-canvas" />;
}
