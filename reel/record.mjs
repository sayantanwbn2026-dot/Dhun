// The shop's own 3D record, with a film camera on it. Runs in a browser; plates.mjs drives it.
import * as THREE from "three";
import { vinylVert, vinylFrag } from "../src/shaders/vinyl";
import { createStudioEnv } from "../src/lib/envMap";
import { W, H, FOCAL, arm, camera, lens, spin, sweep } from "./time.mjs";

const canvas = document.createElement("canvas"); document.body.append(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.setClearColor(0, 0); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, W / H, 0.02, 20), env = createStudioEnv(renderer); scene.environment = env;
for (const [c, i, x, y, z] of [[0xffffff, 1.3, 2.6, 4.2, 3.1], [0xf79b34, 0.55, -3.2, 1.4, 2.2], [0xe4e4ee, 0.9, -1.2, 2, -3]]) { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); }
const chrome = (more) => new THREE.MeshStandardMaterial({ color: 0xc5c6d2, metalness: 1, roughness: 0.18, envMap: env, envMapIntensity: 1.9, ...more });

const uniforms = { uRotation: { value: 0 }, uOpacity: { value: 1 }, uLobeSweep: { value: 0 }, uPointer: { value: 0 }, uTime: { value: 0 } };
const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.012, 512), [chrome({ color: 0xc8cadd, roughness: 0.22, envMapIntensity: 1.2 }), new THREE.ShaderMaterial({ vertexShader: vinylVert, fragmentShader: vinylFrag, uniforms, transparent: true, toneMapped: false }), new THREE.MeshBasicMaterial({ color: 0x050506 })]); scene.add(vinyl);

function labelArt() {
  const n = 2048, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"), m = n / 2;
  const g = x.createRadialGradient(m * 1.18, m * 0.72, 80, m, m, m); for (const [at, col] of [[0, "#F0E552"], [0.28, "#E6EE40"], [0.7, "#DCE63C"], [1, "#B9C03A"]]) g.addColorStop(at, col); x.fillStyle = g; x.beginPath(); x.arc(m, m, m - 3, 0, 7); x.fill();
  const s = x.createRadialGradient(m + n * 0.22, m - n * 0.18, 20, m + n * 0.18, m - n * 0.12, n * 0.42); s.addColorStop(0, "rgba(247,155,52,.5)"); s.addColorStop(0.45, "rgba(247,155,52,.16)"); s.addColorStop(1, "rgba(247,155,52,0)"); x.fillStyle = s; x.fill();
  x.strokeStyle = "rgba(20,22,8,.5)"; x.lineWidth = 8; x.beginPath(); x.arc(m, m, m - 38, 0, 7); x.stroke(); x.lineWidth = 5; x.beginPath(); x.arc(m, m, m * 0.3, 0, 7); x.stroke();
  x.fillStyle = "#14160a"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "700 300px Mono"; x.letterSpacing = "-22px"; x.fillText("Dhun", m - 11, m * 0.44);
  x.letterSpacing = "0px"; x.font = "600 58px Mono"; x.fillText("SIDE A", m * 0.42, m); x.fillText("33 1/3", m * 1.58, m); x.fillText("100 BPM", m, m * 1.52); x.font = "500 44px Mono"; x.fillText("three beats a turn", m, m * 1.62);
  return c;
}
const art = new THREE.CanvasTexture(labelArt()); art.colorSpace = THREE.LinearSRGBColorSpace; art.anisotropy = 16;
const label = new THREE.Mesh(new THREE.CircleGeometry(0.33, 160), new THREE.MeshBasicMaterial({ map: art, transparent: true, toneMapped: false })); label.rotation.x = -Math.PI / 2; const turn = new THREE.Group(); turn.add(label); turn.position.y = 0.0074; scene.add(turn);
const pin = chrome({ color: 0xc9cbd6, roughness: 0.14 }), rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.075, 48), pin), cap = new THREE.Mesh(new THREE.SphereGeometry(0.02, 32, 20), pin); rod.position.y = 0.044; cap.position.y = 0.081; scene.add(rod, cap);

function tonearm() {
  const p = new THREE.Group(), o = new THREE.Vector3(-0.97, 0.22, 0.1), v = (x, y, z) => new THREE.Vector3(x, y, z).sub(o); p.position.copy(o);
  const bright = chrome(), brushed = chrome({ color: 0xb9bac6, roughness: 0.34, metalness: 0.9 }), dark = chrome({ color: 0x16161a, roughness: 0.3 }), put = (to, geo, mat, x, y, z, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; to.add(m); return m; };
  put(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(-0.92, 0.2, 0.04), v(-0.74, 0.17, 0.31), v(-0.6, 0.14, 0.46), v(-0.46, 0.12, 0.51)]), 120, 0.025, 32, false), bright, 0, 0, 0);
  put(p, new THREE.BoxGeometry(0.15, 0.07, 0.12), brushed, 0, 0, 0); put(p, new THREE.CylinderGeometry(0.03, 0.03, 0.07, 32), bright, 0, -0.052, 0); put(p, new THREE.CylinderGeometry(0.048, 0.05, 0.09, 32), dark, -0.1, -0.01, -0.01, Math.PI / 2);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xd8e0ee, metalness: 0.05, roughness: 0.06, transparent: true, opacity: 0.45, envMap: env }); put(p, new THREE.BoxGeometry(0.028, 0.022, 0.028), glass, 0.045, 0.048, 0.03); put(p, new THREE.BoxGeometry(0.022, 0.018, 0.022), glass, -0.035, 0.048, 0.034); put(p, new THREE.BoxGeometry(0.02, 0.016, 0.02), new THREE.MeshBasicMaterial({ color: 0xf79b34 }), 0.012, 0.046, -0.026);
  const from = v(-0.45, 0.1, 0.5), to = v(-0.16, 0.08, 0.6), h = new THREE.Group(); h.position.copy(from); h.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), to.clone().sub(from).normalize());
  put(h, new THREE.BoxGeometry(0.28, 0.05, 0.085), brushed, 0.14, 0, 0); put(h, new THREE.BoxGeometry(0.22, 0.026, 0.006), chrome({ color: 0xd0d2dc, roughness: 0.22 }), 0.12, 0.002, 0.044); put(h, new THREE.BoxGeometry(0.014, 0.046, 0.08), new THREE.MeshBasicMaterial({ color: 0xf3e08a }), 0.275, -0.002, 0, -0.35);
  for (const x of [0.06, 0.16]) put(h, new THREE.CylinderGeometry(0.012, 0.012, 0.012, 24), chrome({ color: 0x999aa8, roughness: 0.28 }), x, 0.028, 0.012); put(h, new THREE.CylinderGeometry(0.004, 0.002, 0.07, 12), chrome({ color: 0xaaaaaa, roughness: 0.25 }), 0.29, -0.04, 0); p.add(h); return p;
}
const needle = tonearm(); scene.add(needle);

/** One picture, as plain bytes from the bottom row up, colours already multiplied by how solid they are. */
function draw(b) {
  const c = camera(b), l = lens(c), a = arm(b), n = 0.02, f = 20, r = (c.roll * Math.PI) / 180;
  cam.position.set(...l.pos); cam.matrixAutoUpdate = false; cam.matrix.makeBasis(new THREE.Vector3(...l.right), new THREE.Vector3(...l.up), new THREE.Vector3(...l.back)); cam.matrix.setPosition(...l.pos); cam.matrixWorldNeedsUpdate = true;
  // A lens whose middle can sit anywhere on the frame, turned by the camera's roll.
  const X = (2 * FOCAL) / W, Y = (2 * FOCAL) / H, co = Math.cos(r), si = Math.sin(r), ox = (2 * c.cx) / W - 1, oy = 1 - (2 * c.cy) / H;
  cam.projectionMatrix.set(X * co, X * si, -ox, 0, -Y * si, Y * co, -oy, 0, 0, 0, -(f + n) / (f - n), (-2 * f * n) / (f - n), 0, 0, -1, 0); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  uniforms.uRotation.value = spin(b); uniforms.uLobeSweep.value = sweep(b); turn.rotation.y = spin(b); needle.rotation.y = (a.turn * Math.PI) / 180; needle.position.y = 0.22 + a.lift;
  renderer.render(scene, cam);
}
window.film = async (beats, url) => {
  const gl = renderer.getContext(), px = new Uint8Array(W * H * 4), sum = new Uint16Array(px.length);
  for (const b of beats) { draw(b); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); if (beats.length > 1) for (let i = 0; i < px.length; i++) sum[i] += px[i]; }
  if (beats.length > 1) for (let i = 0; i < px.length; i++) px[i] = sum[i] / beats.length;
  await fetch(url, { method: "POST", body: px });
};
window.ready = true;
