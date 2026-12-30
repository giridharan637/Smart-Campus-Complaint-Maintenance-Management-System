/* ==========================================================
   Smart Campus Ops — Subtle Three.js Campus Structure (Login)
   Includes graceful CSS fallback if WebGL is unavailable.
   ========================================================== */

(function () {
  const canvas = document.getElementById("login-3d-canvas");
  const fallback = document.getElementById("login-css-fallback");
  if (!canvas) return;

  function enableFallback() {
    canvas.style.display = "none";
    if (fallback) fallback.classList.add("active");
  }

  if (typeof window.THREE === "undefined") {
    enableFallback();
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  } catch (_e) {
    enableFallback();
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 3.2, 12);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);

  // Soft ambient & colored rim lights
  scene.add(new THREE.AmbientLight(0x88a8ff, 0.6));
  const blueLight = new THREE.PointLight(0x5b8cff, 2.2, 30);
  blueLight.position.set(-6, 5, 6);
  scene.add(blueLight);
  const cyanLight = new THREE.PointLight(0x36d6e7, 1.8, 30);
  cyanLight.position.set(6, 4, 4);
  scene.add(cyanLight);
  const purpleLight = new THREE.PointLight(0x9270ff, 1.6, 26);
  purpleLight.position.set(0, -3, 6);
  scene.add(purpleLight);

  // Floating abstract campus cluster group
  const campusGroup = new THREE.Group();
  scene.add(campusGroup);

  const blocks = [
    { x: 0, y: 0.2, z: 0, w: 1.5, h: 3.0, d: 1.5, color: 0x5b8cff },
    { x: -2.1, y: -0.25, z: -0.6, w: 1.2, h: 2.0, d: 1.2, color: 0x36d6e7 },
    { x: 2.2, y: -0.1, z: -0.4, w: 1.3, h: 2.4, d: 1.3, color: 0x9270ff },
    { x: -1.1, y: -0.65, z: 1.8, w: 1.1, h: 1.2, d: 1.1, color: 0x5b8cff },
    { x: 1.25, y: -0.55, z: 1.7, w: 1.0, h: 1.4, d: 1.0, color: 0x36d6e7 },
    { x: 0, y: -0.8, z: -2.1, w: 2.6, h: 0.9, d: 1.1, color: 0x9270ff },
  ];

  blocks.forEach((b) => {
    const geom = new THREE.BoxGeometry(b.w, b.h, b.d);
    const mat = new THREE.MeshPhysicalMaterial({
      color: b.color,
      transparent: true,
      opacity: 0.14,
      roughness: 0.25,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(b.x, b.y, b.z);
    campusGroup.add(mesh);

    const edges = new THREE.EdgesGeometry(geom);
    const lineMat = new THREE.LineBasicMaterial({ color: b.color, transparent: true, opacity: 0.55 });
    const wire = new THREE.LineSegments(edges, lineMat);
    wire.position.copy(mesh.position);
    campusGroup.add(wire);
  });

  // Subtle orbital ring around the campus node
  const ringGeom = new THREE.TorusGeometry(4.2, 0.025, 10, 96);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x36d6e7, transparent: true, opacity: 0.35 });
  const ring = new THREE.Mesh(ringGeom, ringMat);
  ring.rotation.x = Math.PI / 2.25;
  ring.position.y = -0.6;
  campusGroup.add(ring);

  const ring2Geom = new THREE.TorusGeometry(5.1, 0.02, 10, 96);
  const ring2Mat = new THREE.MeshBasicMaterial({ color: 0x9270ff, transparent: true, opacity: 0.22 });
  const ring2 = new THREE.Mesh(ring2Geom, ring2Mat);
  ring2.rotation.x = Math.PI / 2.05;
  ring2.rotation.y = 0.22;
  ring2.position.y = -0.5;
  campusGroup.add(ring2);

  // Subtle ambient particles
  const pCount = 110;
  const positions = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 24;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 12 - 2;
  }
  const pGeom = new THREE.BufferGeometry();
  pGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0x8cb8ff,
    size: 0.08,
    transparent: true,
    opacity: 0.55,
  });
  const particles = new THREE.Points(pGeom, pMat);
  scene.add(particles);

  let mouseX = 0;
  let mouseY = 0;
  window.addEventListener("mousemove", (e) => {
    mouseX = (e.clientX / window.innerWidth - 0.5) * 1.4;
    mouseY = (e.clientY / window.innerHeight - 0.5) * 0.9;
  });

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  campusGroup.position.y = 0.4;

  let animId;
  const clock = new THREE.Clock();
  function animate() {
    animId = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    campusGroup.rotation.y = t * 0.14 + mouseX * 0.25;
    campusGroup.rotation.x = Math.sin(t * 0.25) * 0.06 + mouseY * 0.14;
    campusGroup.position.y = 0.45 + Math.sin(t * 0.65) * 0.18;
    ring.rotation.z = t * 0.1;
    ring2.rotation.z = -t * 0.08;
    particles.rotation.y = t * 0.015;
    renderer.render(scene, camera);
  }
  animate();

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && animId) {
      cancelAnimationFrame(animId);
      animId = null;
    } else if (!document.hidden && !animId) {
      animate();
    }
  });
})();
