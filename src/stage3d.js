// A gatinha em 3D. O humor dela mostra o que a impressora está fazendo.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const PAPER_W = 1.7;          // 57 mm
const DOTS_W = 456;           // 57 mm a 8 pontos por mm
const TOOTH = 12;

export function createStage(host) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(2.5, 4, 4); scene.add(sun);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false; controls.enableZoom = false; controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.6; controls.maxPolarAngle = 1.65;
  controls.minAzimuthAngle = -1.1; controls.maxAzimuthAngle = 1.1;

  const plastic = color => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.35 });
  const shell = plastic(0xfbf9ff), pink = plastic(0xff8fab), ink = plastic(0x1b2b2a);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cat = new THREE.Group(); scene.add(cat);
  const add = (geo, mat, x, y, z, parent = cat) => {
    const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o;
  };

  add(new RoundedBoxGeometry(2.35, 1.5, 1.36, 12, 0.58), shell, 0, -0.75, 0);

  function earGeometry(w, h, depth) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.quadraticCurveTo(-w * 0.3, h * 0.75, -w * 0.1, h * 0.94);
    s.quadraticCurveTo(0, h * 1.06, w * 0.1, h * 0.94);
    s.quadraticCurveTo(w * 0.3, h * 0.75, w / 2, 0);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 5, curveSegments: 20 });
  }
  const ears = [-1, 1].map(side => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.82, -0.14, 0.12);
    ear.rotation.z = -side * 0.34;
    add(earGeometry(0.72, 0.62, 0.16), shell, 0, 0, -0.08, ear);
    add(earGeometry(0.4, 0.36, 0.02), pink, 0, 0.08, 0.13, ear);
    cat.add(ear);
    return { ear, side, base: ear.rotation.z };
  });

  // Três pares de olhos; só um aparece por vez.
  const eyes = { awake: [], sleep: [], happy: [] };
  const arc = new THREE.TorusGeometry(0.105, 0.022, 10, 28, Math.PI);
  for (const side of [-1, 1]) {
    const open = new THREE.Group(); open.position.set(side * 0.48, -0.6, 0.68); cat.add(open);
    add(new THREE.SphereGeometry(0.105, 32, 20), ink, 0, 0, 0, open).scale.z = 0.65;
    add(new THREE.SphereGeometry(0.03, 12, 10), white, 0.035, 0.038, 0.065, open);
    add(new THREE.SphereGeometry(0.013, 10, 8), white, -0.035, -0.03, 0.068, open);
    eyes.awake.push(open);
    const shut = add(arc, ink, side * 0.48, -0.57, 0.69); shut.rotation.z = Math.PI; eyes.sleep.push(shut);
    eyes.happy.push(add(arc, ink, side * 0.48, -0.64, 0.69));

    add(new THREE.CircleGeometry(0.125, 32), new THREE.MeshBasicMaterial({ color: 0xff9db6, transparent: true, opacity: 0.75 }), side * 0.72, -0.86, 0.685);
    for (const [dy, tilt] of [[-0.02, 0.13], [-0.15, -0.11]]) {
      const w = add(new THREE.CapsuleGeometry(0.009, 0.34, 4, 8), ink, side * 1.05, -0.79 + dy, 0.66);
      w.rotation.z = Math.PI / 2 + side * tilt;
    }
    const paw = add(new THREE.SphereGeometry(0.25, 32, 20), shell, side * 0.52, -1.44, 0.5);
    paw.scale.set(1.15, 0.68, 1.1);
    const mouth = add(new THREE.TorusGeometry(0.066, 0.014, 8, 24, Math.PI), ink, side * 0.066, -0.85, 0.69);
    mouth.rotation.z = Math.PI;
  }
  add(new THREE.SphereGeometry(0.07, 20, 14), pink, 0, -0.76, 0.69).scale.set(1.3, 0.85, 0.6);

  const tail = new THREE.Group(); tail.position.set(1.05, -1.22, -0.2); cat.add(tail);
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.38, 0.05, 0.05], [0.56, 0.35, 0], [0.45, 0.68, -0.05]].map(p => new THREE.Vector3(...p)));
  add(new THREE.TubeGeometry(curve, 32, 0.11, 16), shell, 0, 0, 0, tail);
  add(new THREE.SphereGeometry(0.11, 16, 12), pink, ...curve.getPoint(1).toArray(), tail);

  add(new RoundedBoxGeometry(PAPER_W + 0.16, 0.07, 0.17, 3, 0.03), ink, 0, -0.01, -0.1);
  const led = add(new THREE.SphereGeometry(0.035, 16, 10), new THREE.MeshBasicMaterial({ color: 0xa9bdb8 }), 0, -1.18, 0.675);

  // sombra macia no chão
  const spot = document.createElement('canvas'); spot.width = spot.height = 128;
  const sg = spot.getContext('2d');
  const fade = sg.createRadialGradient(64, 64, 8, 64, 64, 64);
  fade.addColorStop(0, '#0008'); fade.addColorStop(1, '#0000');
  sg.fillStyle = fade; sg.fillRect(0, 0, 128, 128);
  const shadow = add(new THREE.PlaneGeometry(3.6, 2.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(spot), transparent: true, depthWrite: false }), 0, -1.63, 0, scene);
  shadow.rotation.x = -Math.PI / 2;

  const sheet = document.createElement('canvas');
  const paperMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, alphaTest: 0.5, toneMapped: false });
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(PAPER_W, 1, 1, 60), paperMat); scene.add(paper);
  let texture, length = 1, shown = 1, grow = 1, target = 1;

  // Curva o papel para trás conforme ele sobe; t é quanto já saiu.
  function shape(t) {
    const height = length * t;
    const p = paper.geometry.attributes.position, uv = paper.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const y = uv.getY(i) * height;
      p.setXYZ(i, p.getX(i), y, -0.1 - 0.032 * y * y);
    }
    p.needsUpdate = true;
    paper.geometry.computeBoundingSphere();
    if (texture) { texture.repeat.set(1, t); texture.offset.set(0, 1 - t); }
  }

  const view = { mid: 0, dist: 8 };
  function fit() {
    const top = Math.max(1.3, Math.min(length, 5.5));
    const half = Math.tan(camera.fov * Math.PI / 360);
    view.mid = (top - 1.65) / 2;
    view.dist = Math.max((top + 2.1) / 2 / half, 3.6 / 2 / (half * camera.aspect));
  }

  function setPaper(source) {
    const h = (source ? source.height : 120) + 32 + 110;   // sobra embaixo: as orelhas não tapam o texto
    sheet.width = DOTS_W; sheet.height = h;
    const g = sheet.getContext('2d');
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, TOOTH);
    for (let x = 0; x < DOTS_W; x += TOOTH * 2) { g.lineTo(x + TOOTH, 0); g.lineTo(x + TOOTH * 2, TOOTH); }
    g.lineTo(DOTS_W, h); g.fill();
    if (source) g.drawImage(source, (DOTS_W - source.width) / 2, 32);
    texture?.dispose();
    texture = new THREE.CanvasTexture(sheet);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    paperMat.map = texture; paperMat.needsUpdate = true;
    const next = PAPER_W * h / DOTS_W;
    if (Math.abs(next - length) > 0.4) grow = 0.75;     // mudou bastante: o papel "desliza" de novo
    length = next;
    fit();
  }

  let mood = 'sleep', since = 0, blinkAt = 3;
  const clock = new THREE.Clock();
  function setMood(next) {
    mood = next; since = clock.elapsedTime;
    led.material.color.set({ sleep: 0xa9bdb8, awake: 0x2fbf71, printing: 0xf2b233, happy: 0x2fbf71 }[next]);
  }
  setMood('sleep');

  function setProgress(t) { target = Math.max(0.03, t); if (t < 0.05) shown = target; }

  renderer.domElement.addEventListener('pointerdown', () => { since = clock.elapsedTime; if (mood === 'awake') blinkAt = since; });

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, age = t - since;
    const ease = 1 - Math.exp(-dt * 9);
    shown += (target - shown) * ease;
    grow += (1 - grow) * (1 - Math.exp(-dt * 6));
    shape(shown * grow);

    const printing = mood === 'printing';
    const face = mood === 'happy' || printing ? 'happy' : mood === 'sleep' ? 'sleep' : 'awake';
    for (const [name, pair] of Object.entries(eyes)) for (const e of pair) e.visible = name === face;
    if (t > blinkAt + 0.14) blinkAt = t + 2 + Math.random() * 3;
    const blink = t > blinkAt ? 0.12 : 1;
    for (const e of eyes.awake) e.scale.y += (blink - e.scale.y) * 0.6;

    if (!calm) {
      const breath = Math.sin(t * (mood === 'sleep' ? 1.6 : 2.4)) * 0.008;
      cat.scale.set(1 - breath / 2, 1 + breath, 1);
      cat.position.x = printing ? Math.sin(t * 55) * 0.008 : 0;
      cat.position.y = mood === 'happy' && age < 0.9 ? Math.abs(Math.sin(age * 7)) * 0.16 * (1 - age / 0.9) : breath * 1.5;
      paper.position.x = cat.position.x;
      tail.rotation.z = Math.sin(t * (printing ? 9 : 2)) * (mood === 'sleep' ? 0.03 : 0.14);
      for (const { ear, side, base } of ears) {
        const twitch = mood !== 'sleep' && (t + side * 1.7) % 6 < 0.25 ? Math.sin(t * 40) * 0.06 : 0;
        ear.rotation.z = base + twitch;
      }
    }

    // a câmera acompanha o tamanho do papel sem pulos, mantendo o ângulo que a pessoa escolheu
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(offset.length() + (view.dist - offset.length()) * ease);
    controls.target.y += (view.mid - controls.target.y) * ease;
    camera.position.copy(controls.target).add(offset);
    controls.update();
    renderer.render(scene, camera);
  }

  camera.position.set(1.6, 1.1, 7.8);
  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    fit();
  }).observe(host);
  renderer.setAnimationLoop(tick);

  return { setPaper, setProgress, setMood };
}
