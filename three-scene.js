/* ── 3D Scroll-Driven World ───────────────────────────────────
   A Three.js scene rendered as a fixed background. The camera
   flies through a path of waypoints, one per page section, and
   its position/look-at target is driven by scroll progress.
------------------------------------------------------------- */
(function () {
  if (typeof THREE === 'undefined') {
    document.getElementById('loader3d')?.classList.add('hidden');
    return;
  }

  const canvas = document.getElementById('world3d');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05050a, 0.018);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);

  /* ── Lights ─────────────────────────────────────────────── */
  const ambient = new THREE.AmbientLight(0x404060, 1.2);
  scene.add(ambient);

  const keyLight = new THREE.PointLight(0x7c3aed, 6, 60);
  keyLight.position.set(0, 5, 0);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x06b6d4, 4, 60);
  rimLight.position.set(0, -5, 10);
  scene.add(rimLight);

  /* ── Starfield particles drifting through the whole path ── */
  const starCount = 1800;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3]     = (Math.random() - 0.5) * 120;
    starPos[i * 3 + 1] = (Math.random() - 0.5) * 120;
    starPos[i * 3 + 2] = (Math.random() - 0.5) * 220 - 40;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0x9d8cf0, size: 0.09, transparent: true, opacity: 0.75 });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  /* ── Helper: glowing wireframe shape ──────────────────────── */
  function makeShape(geometry, color, position) {
    const mat = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.35,
      metalness: 0.3, roughness: 0.35, wireframe: false,
    });
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(...position);

    const wireGeo = new THREE.EdgesGeometry(geometry);
    const wireMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.5 });
    const wire = new THREE.LineSegments(wireGeo, wireMat);
    mesh.add(wire);

    scene.add(mesh);
    return mesh;
  }

  const PURPLE = 0x7c3aed, CYAN = 0x06b6d4, GREEN = 0x10b981, PINK = 0xd4537e;

  /* One signature shape positioned near each section's camera stop */
  const shapes = [
    makeShape(new THREE.IcosahedronGeometry(2.2, 0), PURPLE, [4, 1, -2]),      // hero
    makeShape(new THREE.TorusKnotGeometry(1.4, 0.4, 100, 16), CYAN, [-5, -1, -22]), // about
    makeShape(new THREE.OctahedronGeometry(2, 0), GREEN, [5, 2, -42]),         // skills
    makeShape(new THREE.DodecahedronGeometry(2, 0), PURPLE, [-4, -2, -62]),    // projects
    makeShape(new THREE.TorusGeometry(2, 0.5, 16, 64), CYAN, [4, 1, -82]),     // experience
    makeShape(new THREE.IcosahedronGeometry(1.8, 1), PINK, [-5, 0, -102]),     // certificates
    makeShape(new THREE.SphereGeometry(2, 16, 16), GREEN, [0, 0, -122]),      // contact
  ];

  /* ── Camera waypoints (one per section, in document order) ── */
  const sectionIds = ['hero', 'about', 'skills', 'projects', 'experience', 'certificates', 'contact'];
  const waypoints = [
    { pos: [0, 0, 6],     look: [0, 0, 0] },
    { pos: [-2, 0.5, -16], look: [-5, -1, -22] },
    { pos: [2, -0.5, -36], look: [5, 2, -42] },
    { pos: [-2, 1, -56],  look: [-4, -2, -62] },
    { pos: [2, -1, -76],  look: [4, 1, -82] },
    { pos: [-2, 0.5, -96], look: [-5, 0, -102] },
    { pos: [0, 0, -116],  look: [0, 0, -122] },
  ];

  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();

  function lerpVec(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
  }

  function easeInOut(t) { return t * t * (3 - 2 * t); }

  /* ── Scroll → camera progress ─────────────────────────────── */
  let scrollProgress = 0;
  function updateScrollProgress() {
    const sections = sectionIds.map(id => document.getElementById(id)).filter(Boolean);
    if (!sections.length) return;
    const scrollY = window.scrollY;
    const viewportMid = scrollY + window.innerHeight * 0.4;

    let segIndex = 0;
    let segT = 0;
    for (let i = 0; i < sections.length - 1; i++) {
      const start = sections[i].offsetTop;
      const end = sections[i + 1].offsetTop;
      if (viewportMid >= start && viewportMid < end) {
        segIndex = i;
        segT = easeInOut(Math.min(1, Math.max(0, (viewportMid - start) / (end - start))));
        break;
      }
      if (i === sections.length - 2 && viewportMid >= end) {
        segIndex = i;
        segT = 1;
      }
    }

    const wpA = waypoints[segIndex];
    const wpB = waypoints[Math.min(segIndex + 1, waypoints.length - 1)];
    const pos = lerpVec(wpA.pos, wpB.pos, segT);
    const look = lerpVec(wpA.look, wpB.look, segT);
    tmpPos.set(...pos);
    tmpLook.set(...look);

    scrollProgress = (segIndex + segT) / (waypoints.length - 1);
  }

  window.addEventListener('scroll', updateScrollProgress, { passive: true });
  updateScrollProgress();

  /* ── Subtle mouse parallax ───────────────────────────────── */
  let mouseX = 0, mouseY = 0;
  window.addEventListener('mousemove', e => {
    mouseX = (e.clientX / window.innerWidth - 0.5) * 0.6;
    mouseY = (e.clientY / window.innerHeight - 0.5) * 0.4;
  });

  /* ── Resize ───────────────────────────────────────────────── */
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* ── Render loop ──────────────────────────────────────────── */
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();

    camera.position.lerp(tmpPos, 0.08);
    const lookTarget = tmpLook.clone();
    lookTarget.x += mouseX;
    lookTarget.y += mouseY;
    camera.lookAt(lookTarget);
    camera.position.x += mouseX * 0.3;
    camera.position.y += mouseY * 0.3;

    shapes.forEach((s, i) => {
      s.rotation.x = t * 0.15 + i;
      s.rotation.y = t * 0.2 + i * 0.5;
    });

    stars.rotation.y = t * 0.01;

    keyLight.color.setHSL((scrollProgress * 0.6 + 0.7) % 1, 0.7, 0.55);
    rimLight.color.setHSL((scrollProgress * 0.6 + 0.5) % 1, 0.7, 0.55);

    renderer.render(scene, camera);
  }
  animate();

  /* ── Hide loader once first frame is ready ───────────────── */
  requestAnimationFrame(() => {
    setTimeout(() => document.getElementById('loader3d')?.classList.add('hidden'), 400);
  });
})();
