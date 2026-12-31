import {
  Box,
  Camera,
  FolderOpen,
  Grid3x3,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { WindowInstance } from '../../os/types';
import { formatBytes, getExtension, is3dModelNode } from '../../os/vfs/pathUtils';

type LightingPreset = 'studio' | 'sunset' | 'neon' | 'clay';
type StarterPreset = 'torusKnot' | 'crystal' | 'mechanical';

interface ModelStats {
  name: string;
  vertices: number;
  triangles: number;
  width: number;
  height: number;
  depth: number;
}

const LIGHTING_PRESETS: Record<
  LightingPreset,
  {
    label: string;
    bg: string;
    ambient: number;
    keyColor: number;
    fillColor: number;
    rimColor: number;
    keyIntensity: number;
  }
> = {
  studio: {
    label: '스튜디오',
    bg: '#18191d',
    ambient: 0xffffff,
    keyColor: 0xffffff,
    fillColor: 0x93c5fd,
    rimColor: 0xe0f2fe,
    keyIntensity: 2.1,
  },
  sunset: {
    label: '선셋 웜',
    bg: '#1c1618',
    ambient: 0xffedd5,
    keyColor: 0xfb923c,
    fillColor: 0xf43f5e,
    rimColor: 0xfde68a,
    keyIntensity: 2.3,
  },
  neon: {
    label: '사이버 네온',
    bg: '#0c101d',
    ambient: 0x6366f1,
    keyColor: 0x22d3ee,
    fillColor: 0xe879f9,
    rimColor: 0x38bdf8,
    keyIntensity: 2.4,
  },
  clay: {
    label: '클레이',
    bg: '#e5e7eb',
    ambient: 0xffffff,
    keyColor: 0xffffff,
    fillColor: 0xdbeafe,
    rimColor: 0xf8fafc,
    keyIntensity: 1.8,
  },
};

function createStarterObject(preset: StarterPreset): { obj: THREE.Object3D; label: string } {
  if (preset === 'crystal') {
    const group = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.25, 1),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        metalness: 0.35,
        roughness: 0.18,
        flatShading: true,
      })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.06, 20, 96),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        metalness: 0.75,
        roughness: 0.2,
      })
    );
    ring.rotation.x = Math.PI / 2.4;
    group.add(outer, ring);
    return { obj: group, label: '다면체 크리스탈 (기본 모델)' };
  }

  if (preset === 'mechanical') {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.45, 36),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 })
    );
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 0.62, 24),
      new THREE.MeshStandardMaterial({ color: 0x0a84ff, metalness: 0.6, roughness: 0.3 })
    );
    group.add(core, hub);
    const teeth = 12;
    const toothGeo = new THREE.BoxGeometry(0.24, 0.42, 0.35);
    const toothMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.85,
      roughness: 0.22,
    });
    for (let i = 0; i < teeth; i++) {
      const angle = (i / teeth) * Math.PI * 2;
      const tooth = new THREE.Mesh(toothGeo, toothMat);
      tooth.position.set(Math.cos(angle) * 1.05, 0, Math.sin(angle) * 1.05);
      tooth.rotation.y = -angle;
      group.add(tooth);
    }
    group.rotation.x = 0.45;
    return { obj: group, label: '기어 어셈블리 (기본 모델)' };
  }

  const mesh = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.95, 0.32, 180, 28),
    new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      metalness: 0.45,
      roughness: 0.22,
    })
  );
  return { obj: mesh, label: '토러스 노트 (기본 모델)' };
}

function decodeBase64ToArrayBuffer(dataUrl: string): ArrayBuffer {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function computeModelStats(obj: THREE.Object3D, name: string): ModelStats {
  let vertices = 0;
  let triangles = 0;
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      const pos = child.geometry.attributes.position;
      if (pos) vertices += pos.count;
      if (child.geometry.index) {
        triangles += Math.floor(child.geometry.index.count / 3);
      } else if (pos) {
        triangles += Math.floor(pos.count / 3);
      }
    }
  });
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    name,
    vertices,
    triangles,
    width: Number(size.x.toFixed(2)),
    height: Number(size.y.toFixed(2)),
    depth: Number(size.z.toFixed(2)),
  };
}

export default function ModelViewerApp({ win }: { win: WindowInstance }) {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);
  const updateWindowTitle = useWindowStore((s) => s.updateWindowTitle);

  const mountRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const lightsRef = useRef<{
    ambient: THREE.AmbientLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
  } | null>(null);

  const [lighting, setLighting] = useState<LightingPreset>('studio');
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showSidebar, setShowSidebar] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const autoRotateRef = useRef(autoRotate);
  const isMinimizedRef = useRef(win.isMinimized);
  const rafIdRef = useRef(0);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const loadedFilePathRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (autoRotate) {
      requestRenderRef.current?.();
    }
  }, [autoRotate]);

  useEffect(() => {
    isMinimizedRef.current = win.isMinimized;
    if (win.isMinimized) {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    } else {
      requestRenderRef.current?.();
    }
  }, [win.isMinimized]);

  const vfsModels = useMemo(
    () =>
      Object.values(nodes)
        .filter((n) => !n.path.startsWith('/Trash/') && is3dModelNode(n))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  const fitCameraToObject = useCallback((obj: THREE.Object3D) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    const box = new THREE.Box3().setFromObject(obj);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    const maxDim = Math.max(size.x, size.y, size.z, 0.5);
    const scale = 2.6 / maxDim;
    obj.scale.multiplyScalar(scale);

    // Re-center after normalizing scale
    const normBox = new THREE.Box3().setFromObject(obj);
    const normCenter = new THREE.Vector3();
    normBox.getCenter(normCenter);
    obj.position.sub(normCenter);
    obj.position.y += (normBox.max.y - normBox.min.y) / 2;

    controls.target.set(0, (normBox.max.y - normBox.min.y) / 2, 0);
    camera.position.set(3.4, 2.5, 4.1);
    controls.update();
  }, []);

  const mountObject = useCallback(
    (obj: THREE.Object3D, label: string) => {
      const group = modelGroupRef.current;
      if (!group) return;

      // Clear previous meshes
      while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
        child.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.geometry?.dispose();
            if (Array.isArray(node.material)) {
              node.material.forEach((m) => m.dispose());
            } else {
              node.material?.dispose();
            }
          }
        });
      }

      fitCameraToObject(obj);
      obj.traverse((node) => {
        if (node instanceof THREE.Mesh && node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach((m) => {
            if ('wireframe' in m) {
              (m as THREE.MeshStandardMaterial).wireframe = wireframe;
            }
          });
        }
      });

      group.add(obj);
      setStats(computeModelStats(obj, label));
      setLoadError(null);
      requestRenderRef.current?.();
    },
    [fitCameraToObject, wireframe]
  );

  const loadStarter = useCallback(
    (preset: StarterPreset) => {
      const { obj, label } = createStarterObject(preset);
      mountObject(obj, label);
      updateWindowTitle(win.id, `3D 모델 뷰어 — ${label}`);
    },
    [mountObject, updateWindowTitle, win.id]
  );

  const loadModelFromBuffer = useCallback(
    async (fileName: string, buffer: ArrayBuffer) => {
      const ext = getExtension(fileName);
      setLoadError(null);
      try {
        if (ext === 'stl') {
          const loader = new STLLoader();
          const geometry = loader.parse(buffer);
          geometry.computeVertexNormals();
          const mesh = new THREE.Mesh(
            geometry,
            new THREE.MeshStandardMaterial({
              color: 0x38bdf8,
              metalness: 0.35,
              roughness: 0.32,
            })
          );
          mountObject(mesh, fileName);
        } else if (ext === 'obj') {
          const text = new TextDecoder().decode(buffer);
          const loader = new OBJLoader();
          const obj = loader.parse(text);
          obj.traverse((child) => {
            if (child instanceof THREE.Mesh && !child.material) {
              child.material = new THREE.MeshStandardMaterial({
                color: 0x94a3b8,
                metalness: 0.3,
                roughness: 0.4,
              });
            }
          });
          mountObject(obj, fileName);
        } else if (ext === 'glb' || ext === 'gltf') {
          const loader = new GLTFLoader();
          const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
            loader.parse(buffer, '', (res) => resolve(res), (err) => reject(err));
          });
          mountObject(gltf.scene, fileName);
        } else {
          throw new Error('지원 형식: .glb, .gltf, .stl, .obj');
        }
        updateWindowTitle(win.id, `3D 모델 뷰어 — ${fileName}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '3D 모델을 파싱할 수 없습니다.';
        setLoadError(msg);
        notify('3D 로드 실패', msg, 'warning');
      }
    },
    [mountObject, notify, updateWindowTitle, win.id]
  );

  const loadFromVfsPath = useCallback(
    (path: string) => {
      const node = getNode(path);
      if (!node || node.type !== 'file' || !node.content) return;
      const buf = node.content.startsWith('data:')
        ? decodeBase64ToArrayBuffer(node.content)
        : new TextEncoder().encode(node.content).buffer;
      void loadModelFromBuffer(node.name, buf);
    },
    [getNode, loadModelFromBuffer]
  );

  // Initialize Three.js WebGL scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(LIGHTING_PRESETS.studio.bg);

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.05,
      200
    );
    camera.position.set(3.4, 2.5, 4.1);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxDistance = 30;
    controls.minDistance = 0.8;

    const ambient = new THREE.AmbientLight(0xffffff, 0.75);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(5, 8, 6);
    const fill = new THREE.DirectionalLight(0x93c5fd, 0.9);
    fill.position.set(-5, 3, -4);
    const rim = new THREE.DirectionalLight(0xe0f2fe, 0.8);
    rim.position.set(0, 6, -6);
    scene.add(ambient, key, fill, rim);

    const grid = new THREE.GridHelper(12, 24, 0x3b82f6, 0x334155);
    grid.position.y = 0;
    scene.add(grid);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;
    modelGroupRef.current = modelGroup;
    gridRef.current = grid;
    lightsRef.current = { ambient, key, fill, rim };

    const renderFrame = () => {
      rafIdRef.current = 0;
      if (document.visibilityState === 'hidden' || isMinimizedRef.current) {
        return;
      }
      const shouldRotate = autoRotateRef.current && modelGroup.children.length > 0;
      if (shouldRotate) {
        modelGroup.rotation.y += 0.006;
      }
      const controlsMoved = controls.update();
      renderer.render(scene, camera);

      if ((shouldRotate || controlsMoved) && !rafIdRef.current) {
        rafIdRef.current = requestAnimationFrame(renderFrame);
      }
    };

    const requestRender = () => {
      if (document.visibilityState === 'hidden' || isMinimizedRef.current) {
        return;
      }
      if (!rafIdRef.current) {
        rafIdRef.current = requestAnimationFrame(renderFrame);
      }
    };
    requestRenderRef.current = requestRender;

    controls.addEventListener('change', requestRender);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (rafIdRef.current) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = 0;
        }
      } else {
        requestRender();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Load initial model (VFS payload or procedural Torus Knot)
    const initialPath = win.payload?.filePath ?? null;
    loadedFilePathRef.current = initialPath;
    if (initialPath) {
      loadFromVfsPath(initialPath);
    } else {
      loadStarter('torusKnot');
    }

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
      requestRenderRef.current = null;
      controls.removeEventListener('change', requestRender);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to new 3D files opened from Finder/Desktop while the viewer is already mounted
  useEffect(() => {
    const incoming = win.payload?.filePath ?? null;
    if (!incoming || incoming === loadedFilePathRef.current) return;
    loadedFilePathRef.current = incoming;
    loadFromVfsPath(incoming);
  }, [loadFromVfsPath, win.payload?.filePath]);

  // Sync lighting preset
  useEffect(() => {
    const scene = sceneRef.current;
    const lights = lightsRef.current;
    if (!scene || !lights) return;
    const p = LIGHTING_PRESETS[lighting];
    scene.background = new THREE.Color(p.bg);
    lights.ambient.color.setHex(p.ambient);
    lights.key.color.setHex(p.keyColor);
    lights.key.intensity = p.keyIntensity;
    lights.fill.color.setHex(p.fillColor);
    lights.rim.color.setHex(p.rimColor);
    requestRenderRef.current?.();
  }, [lighting]);

  // Sync wireframe
  useEffect(() => {
    const group = modelGroupRef.current;
    if (!group) return;
    group.traverse((node) => {
      if (node instanceof THREE.Mesh && node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((m) => {
          if ('wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        });
      }
    });
    requestRenderRef.current?.();
  }, [wireframe]);

  // Sync grid visibility
  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
      requestRenderRef.current?.();
    }
  }, [showGrid]);

  const handleLocalFiles = async (files: FileList | File[]) => {
    const file = files[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    await loadModelFromBuffer(file.name, buf);
  };

  const handleSnapshot = async () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');
    const path = getUniquePath('/Pictures', `3d-snapshot-${Date.now().toString().slice(-5)}.png`);
    await writeFile(path, dataUrl, 'image/png');
    notify('3D 스냅샷 저장됨', `'${path}'에 PNG 이미지로 저장했습니다.`, 'success');
  };

  const handleResetCamera = () => {
    if (modelGroupRef.current) modelGroupRef.current.rotation.set(0, 0, 0);
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(3.4, 2.5, 4.1);
      controlsRef.current.target.set(0, 1, 0);
      controlsRef.current.update();
    }
    requestRenderRef.current?.();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Top Toolbar */}
      <div className="app-toolbar" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`os-btn ${showSidebar ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setShowSidebar((v) => !v)}
        >
          <FolderOpen size={13} />
          <span>모델 목록</span>
        </button>
        <button
          type="button"
          className="os-btn os-btn-primary"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={13} />
          <span>3D 파일 열기 (.glb/.stl/.obj)</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".glb,.gltf,.stl,.obj"
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleLocalFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div style={{ width: 1, height: 18, background: 'var(--border-subtle)', margin: '0 2px' }} />

        <button
          type="button"
          className={`os-btn ${wireframe ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setWireframe((v) => !v)}
        >
          <Box size={13} />
          <span>와이어프레임</span>
        </button>
        <button
          type="button"
          className={`os-btn ${autoRotate ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setAutoRotate((v) => !v)}
        >
          {autoRotate ? <Pause size={12} /> : <Play size={12} />}
          <span>자동 회전</span>
        </button>
        <button
          type="button"
          className={`os-btn ${showGrid ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setShowGrid((v) => !v)}
        >
          <Grid3x3 size={13} />
          <span>그리드</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={handleResetCamera}
        >
          <RotateCcw size={12.5} />
          <span>시점 초기화</span>
        </button>

        <div style={{ flex: 1 }} />

        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => void handleSnapshot()}
        >
          <Camera size={13} />
          <span>스냅샷 저장</span>
        </button>
      </div>

      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        {showSidebar && (
          <aside className="py-nb-sidebar">
            <div className="py-side-section">
              <div className="py-side-title">기본 3D 모델</div>
              {(
                [
                  ['torusKnot', '토러스 노트'],
                  ['crystal', '다면체 크리스탈'],
                  ['mechanical', '기어 어셈블리'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className="py-side-item"
                  onClick={() => loadStarter(id)}
                >
                  <span className="py-side-name">{label}</span>
                </button>
              ))}
            </div>

            <div className="py-side-section">
              <div className="py-side-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Sun size={12} />
                  조명 프리셋
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                {(Object.keys(LIGHTING_PRESETS) as LightingPreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`sci-pill-btn ${lighting === key ? 'is-accent' : ''}`}
                    style={{ justifyContent: 'center' }}
                    onClick={() => setLighting(key)}
                  >
                    {LIGHTING_PRESETS[key].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="py-side-section">
              <div className="py-side-title">VFS 3D 파일 ({vfsModels.length})</div>
              {vfsModels.length === 0 ? (
                <div className="py-side-empty">
                  VFS에 저장된 .glb / .stl / .obj 파일이 없습니다. 캔버스에 드래그해 바로 열 수 있습니다.
                </div>
              ) : (
                vfsModels.map((m) => (
                  <button
                    key={m.path}
                    type="button"
                    className="py-side-item"
                    onClick={() => loadFromVfsPath(m.path)}
                  >
                    <span className="py-side-name">{m.name}</span>
                    <span className="py-side-meta">
                      {m.parentPath} · {formatBytes(m.size)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}

        {/* Interactive Three.js WebGL Viewport */}
        <div
          style={{
            flex: 1,
            position: 'relative',
            minWidth: 0,
            overflow: 'hidden',
            outline: isDragOver ? '2px dashed var(--accent)' : 'none',
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (e.dataTransfer.files?.length) {
              void handleLocalFiles(e.dataTransfer.files);
            }
          }}
        >
          <div ref={mountRef} id="viewer3d-canvas-host" style={{ width: '100%', height: '100%' }} />

          {stats && (
            <div
              id="viewer3d-hud"
              style={{
                position: 'absolute',
                left: 12,
                bottom: 12,
                padding: '7px 11px',
                borderRadius: 8,
                background: 'rgba(18, 19, 24, 0.78)',
                backdropFilter: 'blur(10px)',
                border: '1px solid rgba(255,255,255,0.12)',
                color: '#f5f5f7',
                fontSize: 11.5,
                fontFamily: 'var(--font-mono)',
                pointerEvents: 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <strong style={{ fontFamily: 'var(--font-sans)', fontSize: 12 }}>{stats.name}</strong>
              <span>
                정점 {stats.vertices.toLocaleString()} · 삼각형 {stats.triangles.toLocaleString()}
              </span>
              <span style={{ opacity: 0.72 }}>
                크기 {stats.width} × {stats.height} × {stats.depth} · 드래그 회전 / 휠 줌
              </span>
            </div>
          )}

          {loadError && (
            <div
              style={{
                position: 'absolute',
                top: 12,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '8px 14px',
                borderRadius: 8,
                background: 'rgba(255, 69, 58, 0.9)',
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {loadError}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
