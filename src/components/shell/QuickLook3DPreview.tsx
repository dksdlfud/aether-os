import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { getExtension } from '../../os/vfs/pathUtils';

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

export default function QuickLook3DPreview({
  fileName,
  content,
}: {
  fileName: string;
  content: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [meshInfo, setMeshInfo] = useState<string>('3D 모델 로드 중...');

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let cancelled = false;
    let rafId = 0;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#16181f');

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.05,
      200
    );
    camera.position.set(3.2, 2.2, 3.8);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;

    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(5, 8, 6);
    const fill = new THREE.DirectionalLight(0x93c5fd, 0.9);
    fill.position.set(-5, 3, -4);
    scene.add(ambient, key, fill);

    const grid = new THREE.GridHelper(10, 20, 0x3b82f6, 0x334155);
    scene.add(grid);

    const renderFrame = () => {
      rafId = 0;
      const moved = controls.update();
      renderer.render(scene, camera);
      if (moved && !rafId) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const requestRender = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    controls.addEventListener('change', requestRender);

    const mountObj = (obj: THREE.Object3D) => {
      if (cancelled) return;
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.5);
      obj.scale.multiplyScalar(2.4 / maxDim);

      const normBox = new THREE.Box3().setFromObject(obj);
      const center = new THREE.Vector3();
      normBox.getCenter(center);
      obj.position.sub(center);
      obj.position.y += (normBox.max.y - normBox.min.y) / 2;

      controls.target.set(0, (normBox.max.y - normBox.min.y) / 2, 0);
      controls.update();
      scene.add(obj);

      let verts = 0;
      let tris = 0;
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh && child.geometry) {
          const pos = child.geometry.attributes.position;
          if (pos) verts += pos.count;
          if (child.geometry.index) tris += Math.floor(child.geometry.index.count / 3);
          else if (pos) tris += Math.floor(pos.count / 3);
        }
      });
      setMeshInfo(`정점 ${verts.toLocaleString()} · 삼각형 ${tris.toLocaleString()} · 드래그하여 회전`);
      requestRender();
    };

    const load = async () => {
      try {
        const ext = getExtension(fileName);
        const buf = content.startsWith('data:')
          ? decodeBase64ToArrayBuffer(content)
          : new TextEncoder().encode(content).buffer;

        if (ext === 'stl') {
          const geo = new STLLoader().parse(buf);
          geo.computeVertexNormals();
          mountObj(
            new THREE.Mesh(
              geo,
              new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.35, roughness: 0.3 })
            )
          );
        } else if (ext === 'obj') {
          const text = new TextDecoder().decode(buf);
          const obj = new OBJLoader().parse(text);
          obj.traverse((c) => {
            if (c instanceof THREE.Mesh && !c.material) {
              c.material = new THREE.MeshStandardMaterial({
                color: 0x94a3b8,
                metalness: 0.3,
                roughness: 0.4,
              });
            }
          });
          mountObj(obj);
        } else if (ext === 'glb' || ext === 'gltf') {
          const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
            new GLTFLoader().parse(buf, '', (res) => resolve(res), (err) => reject(err));
          });
          mountObj(gltf.scene);
        } else {
          throw new Error('지원하지 않는 3D 모델 형식입니다.');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '3D 모델을 미리볼 수 없습니다.');
        }
      }
    };

    void load();

    const ro = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      controls.removeEventListener('change', requestRender);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    };
  }, [content, fileName]);

  if (error) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: '#fb7185', fontSize: 13 }}>
        {error}
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: 420, borderRadius: 10, overflow: 'hidden' }}>
      <div ref={hostRef} style={{ width: '100%', height: '100%' }} />
      <div
        style={{
          position: 'absolute',
          left: 12,
          bottom: 10,
          padding: '5px 10px',
          borderRadius: 7,
          background: 'rgba(18, 19, 24, 0.78)',
          color: '#f5f5f7',
          fontSize: 11.5,
          fontFamily: 'var(--font-mono)',
          pointerEvents: 'none',
        }}
      >
        {meshInfo}
      </div>
    </div>
  );
}
