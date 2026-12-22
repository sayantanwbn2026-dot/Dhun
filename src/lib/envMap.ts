import * as THREE from "three";

export function createStudioEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x34343c);

  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const strip = new THREE.PlaneGeometry(6, 0.55);

  const s1 = new THREE.Mesh(strip, white);
  s1.position.set(3.2, 4.2, 2.4);
  s1.lookAt(0, 0, 0);
  scene.add(s1);

  const s2 = new THREE.Mesh(strip, white);
  s2.position.set(-4.0, 2.6, 1.6);
  s2.lookAt(0, 0, 0);
  scene.add(s2);

  // Broad soft boxes. Thin strips alone leave the chrome looking black.
  const box = (color: number, w: number, h: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  box(0xe8e8f2, 7, 2.2, 0, 5, -3.5);
  box(0x9a9aac, 5, 3, 5, 2.2, 0);
  box(0xc8c8d8, 3, 2, -5, 3.5, -1);
  box(0x6c6a78, 8, 1.2, 0, 1.2, 6);

  const orange = new THREE.MeshBasicMaterial({ color: 0xf79b34 });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), orange);
  panel.position.set(1.4, 0.4, 3.4);
  panel.lookAt(0, 0, 0);
  scene.add(panel);

  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.2),
    new THREE.MeshBasicMaterial({ color: 0x8890a8 })
  );
  fill.position.set(-1.2, 3.5, -2.5);
  fill.lookAt(0, 0, 0);
  scene.add(fill);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.04, 0.1, 80).texture;
  pmrem.dispose();
  strip.dispose();
  return env;
}
