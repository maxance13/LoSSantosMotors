import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
export async function boot(host, url) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const manager = new T.LoadingManager();
  manager.setURLModifier((u) => {
    if (u === url || u.startsWith("blob:") || u.startsWith("data:image/"))
      return u;
    throw Error("Modèle non autonome");
  });
  const { scene: model } = await new GLTFLoader(manager).loadAsync(url);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(42, 1, 0.01, 1000);
  const box = new T.Box3().setFromObject(model);
  model.position.sub(box.getCenter(new T.Vector3()));
  const size = box.getSize(new T.Vector3()).length();
  const env = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env).texture;
  pmrem.dispose();
  env.dispose();
  scene.add(model, new T.HemisphereLight(0xffffff, 0x8296cf, 1.3));
  camera.position.set(size * 0.87, size * 0.34, size * 0.96);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.saveState();
  controls.enableDamping = true;
  controls.minDistance = size * 0.35;
  controls.maxDistance = size * 3;
  host.append(renderer.domElement);
  const resize = new ResizeObserver(() => {
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight);
  });
  resize.observe(host);
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });
  window.addEventListener("pagehide", (e) => {
    if (e.persisted) return;
    renderer.setAnimationLoop(null);
    resize.disconnect();
    controls.dispose();
    model.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat().filter(Boolean)) {
        for (const p of Object.values(m)) if (p?.isTexture) p.dispose();
        m.dispose();
      }
    });
    scene.environment.dispose();
    renderer.dispose();
  });
  return {
    zoom(n) {
      camera.zoom = n;
      camera.updateProjectionMatrix();
    },
    spin(on) {
      controls.autoRotate = on;
    },
    reset() {
      controls.reset();
    },
  };
}
