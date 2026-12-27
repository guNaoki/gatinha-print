// Maquete 3D da gatinha com o papel saindo. Se o 3D não carregar, o app usa só a prévia plana.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const PAPER_W = 1.7;          // 57 mm
const DOTS_W = 456;           // 57 mm a 8 pontos por mm

export function createStage(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false; controls.enableZoom = false; controls.enableDamping = true;
  controls.minPolarAngle = 0.5; controls.maxPolarAngle = 1.7;
  controls.minAzimuthAngle = -1; controls.maxAzimuthAngle = 1;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x6d8f8a, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(2, 4, 5); scene.add(sun);

  const mat = color => new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
  const shell = mat(0xfdfbff), pink = mat(0xff8fab), ink = mat(0x17201f);
  const add = (geo, m, x, y, z, parent = scene) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o;
  };
  add(new RoundedBoxGeometry(2.3, 1.5, 1.3, 6, 0.45), shell, 0, -0.75, 0);
  for (const side of [-1, 1]) {
    const ear = add(new THREE.ConeGeometry(0.33, 0.55, 24), shell, side * 0.93, 0.08, 0.2);
    ear.rotation.z = -side * 0.45;
    add(new THREE.ConeGeometry(0.17, 0.3, 24), pink, 0, -0.04, 0.22, ear);
    add(new THREE.SphereGeometry(0.095, 24, 16), ink, side * 0.48, -0.62, 0.66);
    add(new THREE.SphereGeometry(0.026, 12, 8), shell, side * 0.48 + 0.035, -0.585, 0.745);
    add(new THREE.CircleGeometry(0.12, 24), pink, side * 0.72, -0.87, 0.657);
    for (const [dy, tilt] of [[-0.02, 0.12], [-0.14, -0.12]]) {
      const w = add(new THREE.BoxGeometry(0.34, 0.016, 0.016), ink, side * 1.02, -0.8 + dy, 0.66);
      w.rotation.z = side * tilt;
    }
  }
  const nose = add(new THREE.SphereGeometry(0.07, 16, 12), pink, 0, -0.76, 0.67);
  nose.scale.set(1.3, 0.8, 0.6);
  for (const side of [-1, 1]) {
    const m = add(new THREE.TorusGeometry(0.07, 0.014, 8, 24, Math.PI), ink, side * 0.07, -0.86, 0.66);
    m.rotation.z = Math.PI;
  }
  add(new THREE.BoxGeometry(PAPER_W + 0.14, 0.04, 0.12), ink, 0, 0.005, -0.1);

  const sheet = document.createElement('canvas');
  let texture, paper, length = 1, shown = 1;
  const paperMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

  // Curva o papel para trás conforme ele sobe.
  function shape(height) {
    paper.geometry.dispose();
    const geo = new THREE.PlaneGeometry(PAPER_W, height, 1, 60);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + height / 2;
      p.setXYZ(i, p.getX(i), y, -0.1 - 0.035 * y * y);
    }
    paper.geometry = geo;
  }

  function frameCamera() {
    const top = Math.max(1.4, Math.min(length, 5.5));
    const mid = (top - 1.5) / 2;
    const tall = top + 1.9;
    const half = Math.tan(camera.fov * Math.PI / 360);
    const dist = Math.max(tall / 2 / half, 3 / 2 / (half * camera.aspect)) * 1.06;
    controls.target.set(0, mid, 0);
    camera.position.set(dist * 0.22, mid + dist * 0.16, dist * 0.97);
    controls.update();
  }

  function setPaper(source) {
    const h = source ? source.height + 64 : 200;
    sheet.width = DOTS_W; sheet.height = h;
    const g = sheet.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, DOTS_W, h);
    if (source) g.drawImage(source, (DOTS_W - source.width) / 2, 32);
    texture?.dispose();
    texture = new THREE.CanvasTexture(sheet);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    paperMat.map = texture; paperMat.needsUpdate = true;
    const next = PAPER_W * h / DOTS_W;
    const moved = Math.abs(next - length) > 0.05;
    length = next;
    if (!paper) { paper = new THREE.Mesh(new THREE.BufferGeometry(), paperMat); scene.add(paper); }
    setProgress(shown);
    if (moved) frameCamera();
  }

  // 0..1: quanto do papel já saiu (o topo da folha sai primeiro).
  function setProgress(t) {
    shown = t;
    const part = Math.max(0.02, t);
    texture.repeat.set(1, part);
    texture.offset.set(0, 1 - part);
    shape(length * part);
  }

  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    frameCamera();
  }).observe(host);
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });

  return { setPaper, setProgress };
}
