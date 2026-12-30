/* ==========================================================
   Smart Campus Ops — Subtle 3D Dashboard Banner Accent
   ========================================================== */

(function () {
  const stage = document.getElementById("hero-3d-stage");
  if (!stage) return;

  const fallback = stage.querySelector(".hero-3d-fallback");
  function showFallback() {
    if (fallback) fallback.classList.add("active");
  }

  if (typeof window.THREE === "undefined" || window.innerWidth < 992) {
    showFallback();
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch (_e) {
    showFallback();
    return;
  }

  const w = 170;
  const h = 132;
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 30);
  camera.position.set(0, 0, 5.2);

  const role = document.body.dataset.role || "student";
  const palette =
    role === "admin"
      ? [0x9270ff, 0x5b8cff]
      : role === "staff"
      ? [0x14b8a6, 0x22c55e]
      : [0x5b8cff, 0x36d6e7];

  const group = new THREE.Group();
  scene.add(group);

  const icoGeom = new THREE.IcosahedronGeometry(1.18, 0);
  const icoMat = new THREE.MeshBasicMaterial({ color: palette[0], transparent: true, opacity: 0.22 });
  group.add(new THREE.Mesh(icoGeom, icoMat));

  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(icoGeom),
    new THREE.LineBasicMaterial({ color: palette[1], transparent: true, opacity: 0.85 })
  );
  group.add(wire);

  const orbit = new THREE.Mesh(
    new THREE.TorusGeometry(1.68, 0.03, 10, 64),
    new THREE.MeshBasicMaterial({ color: palette[1], transparent: true, opacity: 0.55 })
  );
  orbit.rotation.x = 1.1;
  group.add(orbit);

  const clock = new THREE.Clock();
  function renderLoop() {
    if (document.hidden) {
      setTimeout(() => requestAnimationFrame(renderLoop), 400);
      return;
    }
    const t = clock.getElapsedTime();
    group.rotation.y = t * 0.45;
    group.rotation.x = Math.sin(t * 0.5) * 0.25;
    orbit.rotation.z = -t * 0.6;
    renderer.render(scene, camera);
    requestAnimationFrame(renderLoop);
  }
  renderLoop();
})();
