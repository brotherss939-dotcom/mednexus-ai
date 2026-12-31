import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useApp } from '../state';

/**
 * Advanced interactive 3D digital twin of the synthetic hospital campus.
 * Procedural geometry with PBR materials, shadows, environment lighting,
 * selectable buildings connected to demo data records, animated operations,
 * orbit camera controls, and a lightweight 2D fallback.
 */
export default function HospitalNetwork3D({ height = 330 }: { height?: number }) {
  const mount = useRef<HTMLDivElement>(null);
  const { theme, t, data, lang } = useApp();
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const dataRef = useRef<any>(data);
  useEffect(() => { dataRef.current = data; }, [data]);

  const mobile = typeof window !== 'undefined' && window.innerWidth < 640;
  const reducedMotion = typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const isDark = theme === 'dark';

  // 3D scene
  useEffect(() => {
    if (mode !== '3d') return;
    const el = mount.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, powerPreference: mobile ? 'low-power' : 'high-performance' });
    } catch {
      setFailed(true);
      return;
    }

    const isDark = theme === 'dark';
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(isDark ? 0x0b1220 : 0xeaf2fb, 0.032);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    camera.position.set(12, 9, 14);

    const w = el.clientWidth || 1;
    const h = el.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.0 : 1.5));
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDark ? 1.05 : 1.0;
    renderer.shadowMap.enabled = !mobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'pan-y';
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D hospital campus. Drag to rotate, scroll to zoom.');

    // Environment lighting (IBL) from procedural room.
    const pmrem = new THREE.PMREMGenerator(renderer);
    let envTexture: THREE.Texture | null = null;
    try {
      const room = new RoomEnvironment();
      const rt = pmrem.fromScene(room, 0.04);
      envTexture = rt.texture;
      scene.environment = envTexture;
    } catch {
      // ignore; fall back to direct lights
    }

    // Lights
    scene.add(new THREE.AmbientLight(isDark ? 0x6070a0 : 0xffffff, 0.3));
    const hemi = new THREE.HemisphereLight(0x9bbcff, 0x2a3a2a, 0.45);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff5e6, 1.5);
    sun.position.set(8, 14, 6);
    if (!mobile) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 60;
      sun.shadow.camera.left = -18;
      sun.shadow.camera.right = 18;
      sun.shadow.camera.top = 18;
      sun.shadow.camera.bottom = -18;
      sun.shadow.bias = -0.0005;
    }
    scene.add(sun);
    const cyanLight = new THREE.PointLight(0x37d5ff, 1.2, 24);
    cyanLight.position.set(-6, 4, 4);
    scene.add(cyanLight);
    const tealLight = new THREE.PointLight(0x2dd4bf, 1.0, 24);
    tealLight.position.set(6, 3, -4);
    scene.add(tealLight);

    const root = new THREE.Group();
    scene.add(root);

    // Ground + grid
    const groundMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x1a2333 : 0xdfe7f3, roughness: 0.95, metalness: 0.0 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);
    const grid = new THREE.GridHelper(40, 40, isDark ? 0x2a3a55 : 0xb7c6dd, isDark ? 0x1e2a40 : 0xcfd8e8);
    grid.position.y = 0.001;
    scene.add(grid);

    // Building specs
    const specs = [
      { id: 'main', key: 'twin.building.mainHospital', kind: 'hospital', pos: [0, 0, 0] as [number, number, number], size: [6.2, 3.4, 4.2] as [number, number, number], color: 0x3b82f6 },
      { id: 'clinic', key: 'twin.building.clinic', kind: 'clinic', pos: [-7.2, 0, 2.2] as [number, number, number], size: [3.6, 2.2, 3.0] as [number, number, number], color: 0x10b981 },
      { id: 'pharmacy', key: 'twin.building.pharmacy', kind: 'warehouse', pos: [7.4, 0, -1.2] as [number, number, number], size: [4.2, 2.4, 3.6] as [number, number, number], color: 0xf59e0b },
      { id: 'server', key: 'twin.building.serverRoom', kind: 'server', pos: [-7.2, 0, -4.4] as [number, number, number], size: [3.0, 2.6, 2.6] as [number, number, number], color: 0x6366f1 },
      { id: 'ambulance', key: 'twin.building.ambulanceBay', kind: 'ambulance', pos: [3.4, 0, 6.4] as [number, number, number], size: [4.4, 1.8, 2.6] as [number, number, number], color: 0xef4444 },
      { id: 'utility', key: 'twin.building.utilities', kind: 'utility', pos: [8.4, 0, 5.2] as [number, number, number], size: [2.4, 3.2, 2.4] as [number, number, number], color: 0x0ea5e9 },
    ];

    const groups: Record<string, THREE.Group> = {};
    const selectableMeshes: THREE.Mesh[] = [];

    const makeMat = (color: number, roughness = 0.6, metalness = 0.2) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x9fd3ff, roughness: 0.05, metalness: 0.1, transmission: 0.55, thickness: 0.4,
      transparent: true, opacity: 0.75, envMapIntensity: 1.2,
    });

    const metalMat = new THREE.MeshStandardMaterial({ color: 0x8899aa, roughness: 0.3, metalness: 0.85 });

    specs.forEach((spec) => {
      const g = new THREE.Group();
      g.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      const [sx, sy, sz] = spec.size;

      let baseMesh: THREE.Mesh;
      if (spec.kind === 'utility') {
        baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(sx / 2, sx / 2, sy, mobile ? 12 : 24), makeMat(spec.color, 0.5, 0.4));
      } else {
        baseMesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), makeMat(spec.color, 0.6, 0.2));
      }
      baseMesh.position.y = sy / 2;
      baseMesh.castShadow = !mobile;
      baseMesh.receiveShadow = true;
      baseMesh.userData.selectable = true;
      baseMesh.userData.buildingId = spec.id;
      g.add(baseMesh);
      selectableMeshes.push(baseMesh);

      // Roof slab
      const roof = new THREE.Mesh(
        spec.kind === 'utility'
          ? new THREE.CylinderGeometry(sx / 2 + 0.05, sx / 2 + 0.05, 0.15, mobile ? 12 : 24)
          : new THREE.BoxGeometry(sx + 0.2, 0.18, sz + 0.2),
        makeMat(0x475569, 0.5, 0.4),
      );
      roof.position.y = sy + 0.09;
      roof.castShadow = !mobile;
      g.add(roof);

      // Windows (desktop only)
      if (!mobile && spec.kind !== 'utility') {
        const cols = Math.max(2, Math.floor(sx));
        const rows = Math.max(1, Math.floor(sy * 0.7));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const win = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.45), glassMat);
            win.position.set(-sx / 2 + 0.7 + c * 1.0, 0.5 + r * 0.85, sz / 2 + 0.01);
            g.add(win);
          }
        }
      }

      // Building label sprite
      const labelText = t(spec.key);
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = isDark ? 'rgba(15,23,42,0.7)' : 'rgba(255,255,255,0.85)';
        ctx.roundRect(4, 8, 248, 48, 10);
        ctx.fill();
        ctx.font = 'bold 22px sans-serif';
        ctx.fillStyle = isDark ? '#e2e8f0' : '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, 128, 32);
      }
      const tex = new THREE.CanvasTexture(canvas);
      const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(2.4, 0.6, 1);
      sprite.position.set(0, sy + 1.0, 0);
      g.add(sprite);

      // Selection ring (hidden until selected)
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(sx, sz) * 0.55, Math.max(sx, sz) * 0.58, 48),
        new THREE.MeshBasicMaterial({ color: 0x37d5ff, transparent: true, opacity: 0, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      ring.name = 'selectionRing';
      g.add(ring);

      // Contact shadow disc
      if (!mobile) {
        const shadowDisc = new THREE.Mesh(
          new THREE.CircleGeometry(Math.max(sx, sz) * 0.7, 32),
          new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: isDark ? 0.35 : 0.18 }),
        );
        shadowDisc.rotation.x = -Math.PI / 2;
        shadowDisc.position.y = 0.01;
        scene.add(shadowDisc);
        shadowDisc.position.x = spec.pos[0];
        shadowDisc.position.z = spec.pos[2];
      }

      g.userData = { id: spec.id, key: spec.key, kind: spec.kind };
      root.add(g);
      groups[spec.id] = g;
    });

    // Trees (instanced)
    if (!mobile) {
      const trunkGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.6, 6);
      const leafGeo = new THREE.ConeGeometry(0.35, 0.9, 7);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3e2b, roughness: 0.9 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x1f7a4d, roughness: 0.8 });
      const treePositions = [[-3, -3], [3, -3], [-3, 3], [3, 3], [-9, 0], [9, 0], [0, -9], [0, 9]];
      treePositions.forEach(([tx, tz]) => {
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(tx, 0.3, tz);
        trunk.castShadow = true;
        root.add(trunk);
        const leaves = new THREE.Mesh(leafGeo, leafMat);
        leaves.position.set(tx, 1.0, tz);
        leaves.castShadow = true;
        root.add(leaves);
      });
    }

    // Roads
    const roadMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x2a3344 : 0xc9d2df, roughness: 0.9 });
    const road1 = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 26), roadMat);
    road1.rotation.x = -Math.PI / 2;
    road1.position.y = 0.005;
    root.add(road1);
    const road2 = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.4), roadMat);
    road2.rotation.x = -Math.PI / 2;
    road2.position.y = 0.005;
    root.add(road2);

    // Ambulance moving along a path
    const ambulanceGroup = new THREE.Group();
    const ambBody = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.45, 0.55), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    ambBody.position.y = 0.25;
    ambulanceGroup.add(ambBody);
    const ambRoof = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.15, 0.5), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }));
    ambRoof.position.y = 0.55;
    ambulanceGroup.add(ambRoof);
    const ambLight = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.2 }));
    ambLight.position.set(0, 0.7, 0);
    ambulanceGroup.add(ambLight);
    root.add(ambulanceGroup);
    const ambCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2, 0.05, -12),
      new THREE.Vector3(0, 0.05, 0),
      new THREE.Vector3(12, 0.05, 2),
      new THREE.Vector3(0, 0.05, 12),
      new THREE.Vector3(-12, 0.05, 0),
    ], true);

    // Data-flow particles between buildings
    const flowParticles: THREE.Mesh[] = [];
    if (!mobile) {
      const pGeo = new THREE.SphereGeometry(0.07, 8, 8);
      const pMat = new THREE.MeshBasicMaterial({ color: 0x37d5ff });
      for (let i = 0; i < 18; i++) {
        const p = new THREE.Mesh(pGeo, pMat.clone());
        p.userData.flowOffset = i / 18;
        p.userData.flowIndex = i % 3;
        root.add(p);
        flowParticles.push(p);
      }
    }
    const flowCurves = [
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 1.5, 0),
        new THREE.Vector3(-3.5, 2.5, 1),
        new THREE.Vector3(-7.2, 1.1, 2.2),
      ),
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 1.5, 0),
        new THREE.Vector3(3.5, 2.5, -1),
        new THREE.Vector3(7.4, 1.2, -1.2),
      ),
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 1.5, 0),
        new THREE.Vector3(1, 2.5, 3),
        new THREE.Vector3(3.4, 0.9, 6.4),
      ),
    ];

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 6;
    controls.maxDistance = 40;
    controls.maxPolarAngle = Math.PI / 2.1;
    controls.target.set(0, 1.2, 0);

    // Raycaster for selection/hover
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos: { x: number; y: number } | null = null;

    const onPointerDown = (e: PointerEvent) => { downPos = { x: e.clientX, y: e.clientY }; };
    const onPointerUp = (e: PointerEvent) => {
      if (!downPos) return;
      const dx = e.clientX - downPos.x;
      const dy = e.clientY - downPos.y;
      downPos = null;
      if (Math.hypot(dx, dy) > 6) return; // drag, not click
      const rect = el.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(selectableMeshes, false);
      if (hits.length) {
        const id = hits[0].object.userData.buildingId as string;
        setSelectedId(id);
        // highlight
        Object.values(groups).forEach((g) => {
          const ring = g.getObjectByName('selectionRing') as THREE.Mesh | null;
          if (ring) (ring.material as THREE.MeshBasicMaterial).opacity = g.userData.id === id ? 0.85 : 0;
        });
      } else {
        setSelectedId(null);
        Object.values(groups).forEach((g) => {
          const ring = g.getObjectByName('selectionRing') as THREE.Mesh | null;
          if (ring) (ring.material as THREE.MeshBasicMaterial).opacity = 0;
        });
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(selectableMeshes, false);
      const newHover = hits.length ? (hits[0].object.userData.buildingId as string) : null;
      setHoveredId(newHover);
      renderer.domElement.style.cursor = newHover ? 'pointer' : 'grab';
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const resize = () => {
      const nw = el.clientWidth || 1;
      const nh = el.clientHeight || 1;
      renderer.setSize(nw, nh, false);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // Animation loop
    let raf = 0;
    let alive = true;
    const clock = new THREE.Clock();
    const tick = () => {
      if (!alive) return;
      const dt = clock.getDelta();
      const tsec = clock.elapsedTime;
      controls.update();
      if (!reducedMotion) {
        // ambulance
        const u = (tsec * 0.05) % 1;
        const pos = ambCurve.getPoint(u);
        ambulanceGroup.position.copy(pos);
        const tangent = ambCurve.getTangent(u);
        ambulanceGroup.rotation.y = Math.atan2(tangent.x, tangent.z);
        // blinking light
        const lightMesh = ambulanceGroup.children[2] as THREE.Mesh;
        if (lightMesh?.material) {
          (lightMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + Math.sin(tsec * 8) * 0.6;
        }
        // flow particles
        flowParticles.forEach((p) => {
          const off = p.userData.flowOffset as number;
          const ci = p.userData.flowIndex as number;
          const curve = flowCurves[ci % flowCurves.length];
          const pt = curve.getPoint((tsec * 0.18 + off) % 1);
          p.position.copy(pt);
        });
        // rotating utility
        const utilGroup = groups['utility'];
        if (utilGroup) utilGroup.rotation.y += dt * 0.6;
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose()); else mat?.dispose?.();
      });
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      pmrem.dispose();
      if (envTexture) envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
  }, [theme, lang, mode, mobile, reducedMotion, t]);

  const liveData = dataRef.current;
  const specs = [
    { id: 'main', key: 'twin.building.mainHospital' },
    { id: 'clinic', key: 'twin.building.clinic' },
    { id: 'pharmacy', key: 'twin.building.pharmacy' },
    { id: 'server', key: 'twin.building.serverRoom' },
    { id: 'ambulance', key: 'twin.building.ambulanceBay' },
    { id: 'utility', key: 'twin.building.utilities' },
  ];
  const selectedSpec = specs.find((s) => s.id === selectedId);
  const metricsFor = (id: string) => {
    const d = liveData || {};
    switch (id) {
      case 'main':
        return [
          { label: t('dashboard.departments'), value: (d.departments || []).length },
          { label: t('dashboard.staff'), value: (d.staff || []).length },
          { label: t('dashboard.appointments'), value: d.analytics?.kpis?.appointmentsTotal ?? 0 },
          { label: t('dashboard.bedOccupancy'), value: `${d.analytics?.kpis?.avgBedOccupancyPct ?? 0}%` },
        ];
      case 'clinic':
        return [
          { label: t('dashboard.appointments'), value: (d.appointments || []).length },
          { label: t('hospitalOs.tabDepartments'), value: (d.departments || []).length },
        ];
      case 'pharmacy':
        return [
          { label: t('dashboard.lowStock'), value: d.analytics?.kpis?.lowStockItems ?? 0 },
          { label: t('hospitalOs.tabInventory'), value: (d.inventory || []).length },
        ];
      case 'server':
        return [
          { label: t('integrations.status'), value: `${(d.integrations || []).filter((x: any) => x.status === 'connected').length} / ${(d.integrations || []).length}` },
        ];
      case 'ambulance':
        return [
          { label: t('patientConnect.tabAppointments'), value: (d.appointments || []).length },
        ];
      case 'utility':
        return [
          { label: t('hospitalOs.tabEquipment'), value: (d.equipment || []).length },
        ];
      default:
        return [];
    }
  };

  if (failed) {
    return <div className="muted grid place-items-center rounded-xl border border-dashed border-[var(--border)] p-6 text-sm" style={{ height }}>{t('common.webglUnavailable')}</div>;
  }

  // 2D fallback view
  if (mode === '2d') {
    return (
      <div className="relative w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]" style={{ height }}>
        <div className="absolute end-3 top-3 z-10 flex gap-2">
          <button type="button" className="btn btn-sm" onClick={() => setMode('3d')}>{t('twin.view3d')}</button>
        </div>
        <svg viewBox="0 0 400 260" className="h-full w-full">
          <rect width="400" height="260" fill={isDark ? '#0f172a' : '#eaf2fb'} />
          <g stroke={isDark ? '#334155' : '#cbd5e1'} strokeWidth="1">
            {Array.from({ length: 9 }).map((_, i) => <line key={`v${i}`} x1={i * 50} y1={0} x2={i * 50} y2={260} />)}
            {Array.from({ length: 6 }).map((_, i) => <line key={`h${i}`} x1={0} y1={i * 50 + 10} x2={400} y2={i * 50 + 10} />)}
          </g>
          {[
            { id: 'main', x: 185, y: 110, w: 60, h: 40, c: '#3b82f6', label: t('twin.building.mainHospital') },
            { id: 'clinic', x: 60, y: 90, w: 40, h: 30, c: '#10b981', label: t('twin.building.clinic') },
            { id: 'pharmacy', x: 300, y: 100, w: 44, h: 34, c: '#f59e0b', label: t('twin.building.pharmacy') },
            { id: 'server', x: 60, y: 170, w: 34, h: 30, c: '#6366f1', label: t('twin.building.serverRoom') },
            { id: 'ambulance', x: 170, y: 195, w: 46, h: 24, c: '#ef4444', label: t('twin.building.ambulanceBay') },
            { id: 'utility', x: 305, y: 185, w: 26, h: 26, c: '#0ea5e9', label: t('twin.building.utilities') },
          ].map((b) => (
            <g key={b.id} onClick={() => setSelectedId(b.id)} style={{ cursor: 'pointer' }}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={4} fill={b.c} opacity={selectedId === b.id ? 1 : 0.85} stroke={selectedId === b.id ? '#fff' : 'none'} strokeWidth={2} />
              <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 3} textAnchor="middle" fontSize={9} fill="#fff" fontWeight="bold">{b.label}</text>
            </g>
          ))}
        </svg>
        {selectedSpec && (
          <div className="absolute bottom-3 start-3 max-w-[260px] rounded-lg border border-[var(--border)] bg-[var(--glass)] p-3 text-xs backdrop-blur">
            <p className="font-semibold">{t(selectedSpec.key)}</p>
            <div className="mt-2 space-y-1">
              {metricsFor(selectedSpec.id).map((m, i) => (
                <div key={i} className="flex justify-between gap-3"><span className="muted">{m.label}</span><span className="font-medium">{m.value}</span></div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-2xl" style={{ height }}>
      <div className="grid-bg absolute inset-0 opacity-40" />
      <div ref={mount} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      {/* Top controls */}
      <div className="pointer-events-auto absolute top-3 end-3 flex gap-2">
        <button type="button" className="btn btn-sm" onClick={() => setMode('2d')}>{t('twin.view2d')}</button>
      </div>
      {/* Hover tooltip */}
      {hoveredId && !selectedId && (
        <div className="pointer-events-none absolute top-3 start-3 rounded-lg border border-[var(--border)] bg-[var(--glass)] px-2.5 py-1 text-xs font-medium backdrop-blur">
          {t(specs.find((s) => s.id === hoveredId)?.key || '')}
        </div>
      )}
      {/* Info panel */}
      {selectedSpec && (
        <div className="pointer-events-auto absolute bottom-3 start-3 max-w-[280px] rounded-xl border border-[var(--border)] bg-[var(--glass)] p-3 text-xs backdrop-blur">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="font-display font-bold text-sm">{t(selectedSpec.key)}</p>
            <button type="button" className="btn btn-sm" onClick={() => setSelectedId(null)}>{t('common.close')}</button>
          </div>
          <div className="space-y-1.5">
            {metricsFor(selectedSpec.id).map((m, i) => (
              <div key={i} className="flex justify-between gap-3"><span className="muted">{m.label}</span><span className="font-semibold">{m.value}</span></div>
            ))}
          </div>
          <p className="muted mt-2 text-[0.65rem]">{t('twin.syntheticNote')}</p>
        </div>
      )}
      {!selectedId && (
        <div className="pointer-events-none absolute bottom-3 start-3 rounded-lg border border-[var(--border)] bg-[var(--glass)] px-2.5 py-1 text-[0.66rem] font-medium text-[var(--muted)] backdrop-blur">
          {t('dashboard.network3dHint')}
        </div>
      )}
      <div className="pointer-events-none absolute bottom-3 end-3 rounded-lg border border-[var(--border)] bg-[var(--glass)] px-2.5 py-1 text-[0.62rem] text-[var(--muted)] backdrop-blur">
        {t('twin.controlsHint')}
      </div>
    </div>
  );
}
