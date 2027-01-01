import { useEffect, useRef } from "react";
import { animate } from "framer-motion";
import { scratch } from "@/lib/sound";
import { beatTune, scratchTune, toggleTune } from "@/lib/tune";
import { content } from "@/content/store";
import { director } from "./director";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { vinylVert, vinylFrag } from "@/shaders/vinyl";
import { FLOOR, bakeVert, onDiscFrag, onFloorFrag, shadeFrag, shadeVert } from "@/shaders/shade";
import { createLabelTexture } from "@/lib/labelTexture";
import { createStudioEnv } from "@/lib/envMap";

type RecordMotion = {
  opacity: number;
  sweep: number;
  arm: number;
  streak: number;
  spin: boolean;
};

type Props = {
  reduced: boolean;
  /** Called once, when the first frame is on screen. */
  onReady?: () => void;
};

function makeChrome(env: THREE.Texture, extra?: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial({
    color: 0xc5c6d2,
    metalness: 1,
    roughness: 0.18,
    envMap: env,
    envMapIntensity: 1.9,
    ...extra,
  });
}

/** What throws a shadow: from, to, and half the width at each end. The arm as buildTonearm makes it, and the spindle. */
const PARTS: [number[], number[]][] = [
  [[-0.92, 0.2, 0.04, 0.025], [-0.83, 0.188, 0.18, 0.025]],
  [[-0.83, 0.188, 0.18, 0.025], [-0.74, 0.17, 0.31, 0.025]],
  [[-0.74, 0.17, 0.31, 0.025], [-0.6, 0.14, 0.46, 0.025]],
  [[-0.6, 0.14, 0.46, 0.025], [-0.45, 0.115, 0.51, 0.025]],
  [[-0.41, 0.085, 0.514, 0.044], [-0.2, 0.07, 0.586, 0.044]],
  [[-0.17, 0.07, 0.597, 0.006], [-0.175, 0, 0.594, 0.003]],
  [[-1.0, 0.2, 0.1, 0.058], [-0.94, 0.2, 0.1, 0.058]],
  [[-1.1, 0.2, 0.09, 0.045], [-1.05, 0.2, 0.09, 0.045]],
  [[0, 0, 0, 0.02], [0, 0.09, 0, 0.017]],
];

function buildTonearm(env: THREE.Texture): THREE.Group {
  const pivot = new THREE.Group();
  const origin = new THREE.Vector3(-0.97, 0.22, 0.10);
  pivot.position.copy(origin);

  const chrome = makeChrome(env);
  const brushed = makeChrome(env, { color: 0xb9bac6, roughness: 0.34, metalness: 0.9 });
  const dark = makeChrome(env, { color: 0x3a3a42, roughness: 0.36, metalness: 0.5 });
  const satin = makeChrome(env, { color: 0x7d7e8b, roughness: 0.46, metalness: 0.7, envMapIntensity: 1.3 });

  const pts = [
    new THREE.Vector3(-0.92, 0.2, 0.04).sub(origin),
    new THREE.Vector3(-0.74, 0.17, 0.31).sub(origin),
    new THREE.Vector3(-0.6, 0.14, 0.46).sub(origin),
    new THREE.Vector3(-0.46, 0.12, 0.51).sub(origin),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.025, 18, false), chrome);
  tube.castShadow = false;
  pivot.add(tube);

  // pivot block
  const block = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.07, 0.12, 4, 0.012), satin);
  block.position.set(0, 0, 0);
  pivot.add(block);

  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 20), chrome);
  cyl.position.set(0, -0.052, 0);
  pivot.add(cyl);

  const cw = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.09, 20), dark);
  cw.rotation.z = Math.PI / 2;
  cw.position.set(-0.1, -0.01, -0.01);
  pivot.add(cw);

  const acrylic = new THREE.MeshPhysicalMaterial({
    color: 0xd8e0ee,
    metalness: 0.05,
    roughness: 0.06,
    transparent: true,
    opacity: 0.45,
    envMap: env,
  });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.028), acrylic);
  b1.position.set(0.045, 0.048, 0.03);
  pivot.add(b1);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.022), acrylic);
  b2.position.set(-0.035, 0.048, 0.034);
  pivot.add(b2);
  const amber = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.016, 0.02),
    new THREE.MeshBasicMaterial({ color: 0xf79b34, transparent: true, opacity: 0.85 })
  );
  amber.position.set(0.012, 0.046, -0.026);
  pivot.add(amber);

  // headshell
  const hsStart = new THREE.Vector3(-0.45, 0.1, 0.5).sub(origin);
  const hsEnd = new THREE.Vector3(-0.16, 0.08, 0.6).sub(origin);
  const hs = new THREE.Group();
  hs.position.copy(hsStart);
  const dir = hsEnd.clone().sub(hsStart).normalize();
  hs.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);

  const body = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.05, 0.085, 4, 0.01), brushed);
  body.position.set(0.14, 0, 0);
  hs.add(body);

  const side = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.026, 0.006),
    makeChrome(env, { color: 0xd0d2dc, roughness: 0.22 })
  );
  side.position.set(0.12, 0.002, 0.044);
  hs.add(side);

  const face = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.046, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xf3e08a })
  );
  face.position.set(0.275, -0.002, 0);
  face.rotation.z = -0.35;
  hs.add(face);

  const screwMat = makeChrome(env, { color: 0x999aa8, roughness: 0.28 });
  for (const sx of [0.06, 0.16]) {
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 14), screwMat);
    sc.position.set(sx, 0.028, 0.012);
    hs.add(sc);
  }

  const stylus = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.002, 0.07, 8),
    makeChrome(env, { color: 0xaaaaaa, roughness: 0.25 })
  );
  stylus.position.set(0.29, -0.04, 0);
  hs.add(stylus);

  pivot.add(hs);
  return pivot;
}

function drawStreak(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cOuter: string,
  cInner: string,
  opacity: number
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = opacity;

  const along = ctx.createLinearGradient(0, 0, len, 0);
  along.addColorStop(0, "rgba(0,0,0,0)");
  along.addColorStop(0.12, cOuter);
  along.addColorStop(0.45, cInner);
  along.addColorStop(0.82, cInner);
  along.addColorStop(1, "rgba(0,0,0,0)");

  // Stacked soft bands instead of ctx.filter blur, which Safari lacks.
  ctx.fillStyle = along;
  for (const [half, a] of [[13, 0.07], [9, 0.1], [6, 0.14], [3.5, 0.2], [1.8, 0.3]]) {
    ctx.globalAlpha = opacity * a;
    ctx.fillRect(0, -half, len, half * 2);
  }
  ctx.globalAlpha = opacity;
  ctx.fillRect(0, -0.75, len, 1.5);
  ctx.restore();
}

function drawFallbackVinyl(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rotation: number,
  opacity: number
) {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = opacity;
  const cx = w * 0.5;
  const cy = h * 0.48;
  const rx = w * 0.338;
  const ry = h * 0.27;

  ctx.translate(cx, cy);

  // disc
  ctx.save();
  ctx.scale(1, ry / rx);
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fillStyle = "#0d0d0e";
  ctx.fill();

  const conic = ctx.createConicGradient(-rotation, 0, 0);
  // canvas conic is clockwise from +x; our lobes are CCW so negate
  const stop = (deg: number, color: string) => {
    const t = ((-deg) / 360 + 1) % 1;
    conic.addColorStop(t, color);
  };
  stop(318, "rgba(234,250,66,0.95)");
  stop(330, "rgba(255,255,240,0.35)");
  stop(350, "rgba(0,0,0,0)");
  stop(24, "rgba(108,106,123,0.35)");
  stop(60, "rgba(247,155,52,0.75)");
  stop(75, "rgba(214,135,43,0.4)");
  stop(100, "rgba(0,0,0,0)");
  stop(120, "rgba(141,143,70,0.3)");
  stop(146, "rgba(217,225,58,0.35)");
  stop(170, "rgba(0,0,0,0)");
  stop(192, "rgba(104,95,83,0.35)");
  stop(220, "rgba(0,0,0,0)");
  stop(240, "rgba(190,185,204,0.85)");
  stop(255, "rgba(255,255,255,0.4)");
  stop(280, "rgba(0,0,0,0)");
  stop(300, "rgba(110,108,113,0.3)");
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = conic;
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";

  const grooves = ctx.createRadialGradient(0, 0, rx * 0.42, 0, 0, rx);
  for (let i = 0; i < 40; i++) {
    const t = i / 40;
    grooves.addColorStop(t, i % 2 === 0 ? "rgba(0,0,0,0.28)" : "rgba(255,255,255,0.03)");
  }
  ctx.fillStyle = grooves;
  ctx.fill();

  // dead wax
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = "#09090a";
  ctx.fill();

  // label
  const lg = ctx.createRadialGradient(rx * 0.08, -rx * 0.06, 4, 0, 0, rx * 0.33);
  lg.addColorStop(0, "#E4C84A");
  lg.addColorStop(0.45, "#D6DC3A");
  lg.addColorStop(1, "#A7AD39");
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.33, 0, Math.PI * 2);
  ctx.fillStyle = lg;
  ctx.fill();
  ctx.strokeStyle = "rgba(20,22,8,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.31, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.13, 0, Math.PI * 2);
  ctx.stroke();

  // spindle
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.025, 0, Math.PI * 2);
  ctx.fillStyle = "#c8cad4";
  ctx.fill();
  ctx.restore();

  // tonearm 2d
  ctx.strokeStyle = "#c9cad6";
  ctx.lineWidth = Math.max(3, w * 0.008);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-rx * 1.05, -ry * 0.15);
  ctx.bezierCurveTo(-rx * 0.7, -ry * 0.05, -rx * 0.45, ry * 0.22, -rx * 0.18, ry * 0.28);
  ctx.stroke();
  ctx.fillStyle = "#111";
  ctx.fillRect(-rx * 0.32, ry * 0.2, rx * 0.22, ry * 0.08);

  ctx.restore();
}

/** 33 1/3 RPM is one turn every 1.8 seconds, clockwise, which is negative here. */
const CRUISE = (-Math.PI * 2) / 1.8;
/** The canvas is 961 by 760 units, seen from here. */
const VIEW = { fov: 39.33, y: 1.806, z: 2.869 };

export default function RecordScene({ reduced, onReady }: Props) {
  const ready = useRef(onReady);
  const hitRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const streakRef = useRef<HTMLCanvasElement>(null);
  const motion = useRef<RecordMotion>({
    opacity: reduced ? 1 : 0,
    sweep: reduced ? 0 : -25,
    arm: 0,
    streak: 1,
    spin: !reduced,
  });

  // The light sweeps in over the still picture, then the flares catch.
  useEffect(() => {
    if (reduced) return;
    const m = motion.current;
    const ease = [0.16, 1, 0.3, 1] as const;
    const runs = [
      animate(0, 1, { duration: 0.5, ease, onUpdate: (v) => (m.opacity = v) }),
      animate(-25, 0, { duration: 1.4, ease, onUpdate: (v) => (m.sweep = v) }),
      animate(1, 1.45, { duration: 0.35, delay: 1.1, repeat: 1, repeatType: "reverse", onUpdate: (v) => (m.streak = v) }),
    ];
    return () => runs.forEach((r) => r.stop());
  }, [reduced]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const glCanvas = glRef.current;
    const streakCanvas = streakRef.current;
    if (!wrap || !glCanvas || !streakCanvas) return;

    let disposed = false;
    let useGL = true;
    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;
    let vinylUniforms: THREE.ShaderMaterial["uniforms"] | null = null;
    let labelMesh: THREE.Group | null = null;
    let armPivot: THREE.Group | null = null;
    let disc: THREE.Group | null = null;
    let slow = 0;
    let quality = 1;
    let warm = false;
    let fadeMats: THREE.Material[] = [];
    let raf = 0;
    let last = performance.now();
    let rotation = 0;
    let pointerX = 0;
    let pointerY = 0;
    let dampX = 0;
    let dampY = 0;
    let visible = document.visibilityState === "visible";
    let onScreen = true;
    const fallback2d = streakCanvas.getContext("2d");

    // Scratching: hold the record and it follows your hand; let go and the
    // motor pulls it back to speed.
    const hit = hitRef.current;
    let held = false;
    let heldAngle = 0;
    let far = 0, down = 0;
    let turned = 0;
    let speed = reduced ? 0 : CRUISE;
    let wobble = 0;
    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const spot = new THREE.Vector3();
    /** Where on the record the pointer is: angle, and distance from the spindle. */
    const touch = (e: PointerEvent) => {
      const r = wrap.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = 1 - ((e.clientY - r.top) / r.height) * 2;
      if (!camera) return { a: Math.atan2(ny * 1.4, nx), r: Math.hypot(nx / 0.68, ny / 0.6) };
      ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
      if (!ray.ray.intersectPlane(plane, spot)) return { a: 0, r: 9 };
      return { a: Math.atan2(-spot.z, spot.x), r: Math.hypot(spot.x, spot.z) };
    };
    const grab = (e: PointerEvent) => {
      const at = touch(e);
      if (at.r > 1.02 || at.r < 0.12) return;
      held = true;
      heldAngle = at.a;
      turned = 0;
      far = 0; down = e.timeStamp;
      hit!.setPointerCapture(e.pointerId);
      hit!.dataset.held = "";
    };
    const pull = (e: PointerEvent) => {
      if (!held) return;
      // Use every position the hand passed through, not just the last one.
      const all = e.type === "pointermove" ? e.getCoalescedEvents?.() ?? [] : [];
      let sum = 0;
      for (const p of all.length ? all : [e]) {
        const at = touch(p);
        let d = at.a - heldAngle;
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        heldAngle = at.a;
        if (at.r > 0.12) sum += d;
      }
      turned += sum;
      far += Math.abs(sum);
    };
    const drop = (e: PointerEvent) => {
      if (!held) return;
      held = false;
      delete hit!.dataset.held;
      scratchTune(null);
      // A press that turned nothing is someone putting the needle down, or lifting it.
      if (e.type === "pointerup" && far < 0.06 && e.timeStamp - down < 350 && content.site.tune) void toggleTune();
    };
    const raw = "onpointerrawupdate" in window ? "pointerrawupdate" : "pointermove";
    hit?.addEventListener("lostpointercapture", drop);
    hit?.addEventListener("pointerdown", grab);
    hit?.addEventListener(raw as "pointermove", pull);
    hit?.addEventListener("pointerup", drop);
    hit?.addEventListener("pointercancel", drop);

    const io = new IntersectionObserver((all) => {
      onScreen = all[all.length - 1].isIntersecting;
      if (!onScreen) scratch(0);
    });
    io.observe(wrap);

    const mouse = (e: MouseEvent) => {
      const r = wrap.getBoundingClientRect();
      pointerX = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointerY = ((e.clientY - r.top) / r.height) * 2 - 1;
    };
    window.addEventListener("mousemove", mouse, { passive: true });

    const onVis = () => {
      visible = document.visibilityState === "visible";
    };
    document.addEventListener("visibilitychange", onVis);

    try {
      renderer = new THREE.WebGLRenderer({
        canvas: glCanvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(VIEW.fov, 961 / 760, 0.05, 20);
      camera.position.set(0, 1.806, 2.869);
      camera.lookAt(0, 0, 0);

      const env = createStudioEnv(renderer);
      scene.environment = env;
      const key = new THREE.DirectionalLight(0xffffff, 1.3);
      key.position.set(2.6, 4.2, 3.1);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xf79b34, 0.55);
      fill.position.set(-3.2, 1.4, 2.2);
      scene.add(fill);
      const rimL = new THREE.DirectionalLight(0xe4e4ee, 0.9);
      rimL.position.set(-1.2, 2.0, -3.0);
      scene.add(rimL);

      const geo = new THREE.CylinderGeometry(1, 1, 0.012, 256);
      const uniforms = {
        uRotation: { value: 0 },
        uOpacity: { value: motion.current.opacity },
        uLobeSweep: { value: motion.current.sweep },
        uPointer: { value: 0 },
        uTime: { value: 0 },
      };
      vinylUniforms = uniforms;
      const vinylMat = new THREE.ShaderMaterial({
        vertexShader: vinylVert,
        fragmentShader: vinylFrag,
        uniforms,
        transparent: true,
        toneMapped: false,
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xc8cadd,
        metalness: 1,
        roughness: 0.22,
        envMap: env,
        envMapIntensity: 1.2,
        transparent: true,
      });
      const botMat = new THREE.MeshBasicMaterial({
        color: 0x050506,
        transparent: true,
      });
      const vinyl = new THREE.Mesh(geo, [rimMat, vinylMat, botMat]);
      disc = new THREE.Group();
      disc.add(vinyl);
      scene.add(disc);
      fadeMats = [rimMat, botMat];

      const texture = (side?: string) => {
        const t = new THREE.CanvasTexture(createLabelTexture(side));
        t.colorSpace = THREE.LinearSRGBColorSpace;
        t.anisotropy = 8;
        return t;
      };
      const sideA = texture();
      const label = new THREE.Mesh(
        new THREE.CircleGeometry(0.33, 80),
        new THREE.MeshBasicMaterial({
          map: sideA,
          transparent: true,
          toneMapped: false,
        })
      );
      label.rotation.x = -Math.PI / 2;
      const labelGroup = new THREE.Group();
      labelGroup.add(label);
      labelGroup.position.y = 0.0074;
      disc.add(labelGroup);
      labelMesh = labelGroup;

      const spindleMat = makeChrome(env, { color: 0xc9cbd6, roughness: 0.24, metalness: 0.55 }) // upright steel mirrors the floor, so on its own it would look black;
      const spindle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.075, 24),
        spindleMat
      );
      spindle.position.y = 0.044;
      scene.add(spindle);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 10), spindleMat);
      cap.position.y = 0.081;
      scene.add(cap);
      armPivot = buildTonearm(env);
      scene.add(armPivot);

      const from = PARTS.map(([a]) => new THREE.Vector4(...a)), to = PARTS.map(([, b]) => new THREE.Vector4(...b));
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Camera();
      const shade = (fragmentShader: string, geometry: THREE.BufferGeometry, light: number, order: number) => {
        // Once: work the shadow out, into a picture.
        const picture = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
        picture.texture.anisotropy = 2;
        const bake = new THREE.ShaderMaterial({ vertexShader: bakeVert, fragmentShader, uniforms: { uFrom: { value: from }, uTo: { value: to } }, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
        quad.material = bake;
        quad.frustumCulled = false;
        renderer!.setRenderTarget(picture);
        renderer!.render(quad, flat);
        renderer!.setRenderTarget(null);
        bake.dispose();
        // Every frame: show it.
        const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
          vertexShader: shadeVert, fragmentShader: shadeFrag, uniforms: { uMap: { value: picture.texture }, uOpacity: uniforms.uOpacity, uLight: { value: light } },
          transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true,
          blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.renderOrder = order;
        scene!.add(mesh);
        return mesh;
      };
      shade(onFloorFrag, new THREE.PlaneGeometry(FLOOR.w, FLOOR.d), 0.25, -1).position.set(FLOOR.x, FLOOR.y, FLOOR.z);
      shade(onDiscFrag, new THREE.CircleGeometry(1, 128), 1, 1).position.y = 0.0085;
      quad.geometry.dispose();
      // The arm and the spindle stand on the record, so they are drawn after the shadow on it.
      for (const part of [armPivot, spindle, cap]) part.traverse((o) => { o.renderOrder = 2; });
      // The graphics chip gets ready on its own time, so a finger that is already scrolling isn't held up.
      const set = () => { warm = true; };
      renderer.compileAsync(scene, camera).then(set, set);
    } catch {
      useGL = false;
    }

    const resize = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
      if (useGL && renderer) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        if (camera) camera.aspect = w / h;
        camera?.updateProjectionMatrix();
      }
      streakCanvas.width = Math.max(1, Math.floor(w * dpr));
      streakCanvas.height = Math.max(1, Math.floor(h * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const paintStreaks = (boost: number, t: number, clear = true) => {
      const ctx = streakCanvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (clear) ctx.clearRect(0, 0, streakCanvas.width, streakCanvas.height);
      if (boost < 0.01) return;
      const k = streakCanvas.width / 961;
      ctx.setTransform(k, 0, 0, k, streakCanvas.width / 2, streakCanvas.height / 2);

      const drift = 1 + 0.08 * Math.sin((t * Math.PI * 2) / 6);
      const op = motion.current.opacity * boost * drift;
      const cx = 0;
      const cy = 0;

      // Two rays, not a firework: one through the spindle, one trailing off the rim.
      drawStreak(ctx, cx + 177, cy - 178, cx - 95, cy + 108, "rgba(247,156,51,0.9)", "rgba(255,255,180,1)", op * 0.85);
      drawStreak(ctx, cx + 100, cy + 48, cx + 382, cy + 222, "rgba(242,251,86,0.7)", "rgba(140,210,180,0.35)", op * 0.5);
    };

    const tick = (now: number) => {
      if (disposed) return;
      raf = requestAnimationFrame(tick);
      if (!visible || !onScreen || director.still || (useGL && !warm)) {
        last = now;
        return;
      }
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      const m = motion.current;
      if (held) {
        speed = speed * 0.5 + (turned / Math.max(dt, 0.001)) * 0.5;
        rotation += turned;
        wobble += turned * 10;
        turned = 0;
        scratch(speed);
        scratchTune(speed / CRUISE);
      } else {
        const target = m.spin ? CRUISE : 0;
        speed += (target - speed) * Math.min(1, dt * 2.6);
        rotation += speed * dt;
        turned = 0;
        scratch(Math.abs(speed - target) > 1.2 ? speed - target : 0);
      }
      if (!held) wobble *= Math.exp(-dt * 5);
      dampX += (pointerX - dampX) * 0.04;
      dampY += (pointerY - dampY) * 0.04;

      // On a slow machine give up sharpness before smoothness. Sound is never touched.
      slow = dt > 1 / 45 ? slow + dt : Math.max(0, slow - dt * 2);
      if (slow > 2 && quality > 0.5) { quality *= 0.75; slow = 0; resize(); }

      const flare = m.streak + Math.min(0.5, Math.abs(wobble) * 0.02) + beatTune() * 0.5;
      if (useGL) paintStreaks(flare, now / 1000);

      if (useGL && renderer && scene && camera && vinylUniforms) {
        vinylUniforms.uRotation.value = rotation;
        vinylUniforms.uOpacity.value = m.opacity;
        vinylUniforms.uLobeSweep.value = m.sweep + wobble;
        vinylUniforms.uPointer.value = dampX * 4;
        vinylUniforms.uTime.value = now / 1000;
        if (labelMesh) {
          labelMesh.rotation.y = rotation;
          const lm = (labelMesh.children[0] as THREE.Mesh)
            .material as THREE.MeshBasicMaterial;
          lm.opacity = m.opacity;
        }
        fadeMats.forEach((mat) => {
          mat.opacity = m.opacity;
          mat.transparent = true;
        });
        if (armPivot) {
          armPivot.rotation.y = (m.arm * Math.PI) / 180;
          armPivot.position.y = 0.22;
          armPivot.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            const mats = Array.isArray(mesh.material)
              ? mesh.material
              : [mesh.material];
            mats.forEach((mat) => {
              const anyMat = mat as THREE.Material & { userData: { baseOpacity?: number } };
              if (anyMat.userData.baseOpacity == null) {
                anyMat.userData.baseOpacity = mat.opacity ?? 1;
              }
              mat.transparent = true;
              mat.opacity = anyMat.userData.baseOpacity * m.opacity;
              mat.depthWrite = m.opacity > 0.95;
            });
          });
        }
        camera.position.set(dampX * 0.05, VIEW.y - dampY * 0.03, VIEW.z);
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      } else if (fallback2d) {
        fallback2d.setTransform(1, 0, 0, 1, 0, 0);
        drawFallbackVinyl(
          fallback2d,
          streakCanvas.width,
          streakCanvas.height,
          rotation,
          m.opacity
        );
        paintStreaks(flare, now / 1000, false);
      }
      if (ready.current && m.opacity > 0.9) { ready.current(); ready.current = undefined; }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", mouse);
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      io.disconnect();
      scratch(0);
      hit?.removeEventListener("pointerdown", grab);
      hit?.removeEventListener(raw as "pointermove", pull);
      hit?.removeEventListener("lostpointercapture", drop);
      hit?.removeEventListener("pointerup", drop);
      hit?.removeEventListener("pointercancel", drop);
      renderer?.dispose();
    };
  }, [reduced]);

  return (
    <div className="record-wrap" ref={wrapRef} aria-hidden="true">
      <canvas ref={glRef} />
      <canvas
        className="streak-canvas"
        ref={streakRef}
      />
      <div className="record-hit" ref={hitRef} data-play="" />
    </div>
  );
}
