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

  /* ── Tech-themed shape factories ──────────────────────────── */
  function makeGroup(position) {
    const g = new THREE.Group();
    g.position.set(...position);
    scene.add(g);
    return g;
  }
  function glowMat(color, opacity = 1) {
    return new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.45,
      metalness: 0.3, roughness: 0.35, transparent: opacity < 1, opacity,
    });
  }
  function lineMat(color, opacity = 0.6) {
    return new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  }

  /* Atom: nucleus + 3 tilted electron orbit rings */
  function createAtom(color, position) {
    const g = makeGroup(position);
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), glowMat(color)));

    const ringGeo = new THREE.TorusGeometry(2, 0.045, 8, 64);
    const tilts = [0, Math.PI / 3, -Math.PI / 3];
    g.userData.electrons = [];
    tilts.forEach((tilt, i) => {
      const ring = new THREE.Mesh(ringGeo, glowMat(color, 0.85));
      ring.rotation.x = Math.PI / 2;
      ring.rotation.y = tilt;
      g.add(ring);

      const electron = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), glowMat(0xffffff));
      electron.userData = { angle: i * 2, tilt, radius: 2 };
      g.add(electron);
      g.userData.electrons.push(electron);
    });
    return g;
  }

  /* Neural network: central node + orbiting nodes connected by edges */
  function createNetworkNodes(color, position) {
    const g = makeGroup(position);
    const nodeGeo = new THREE.SphereGeometry(0.18, 12, 12);
    const center = new THREE.Mesh(nodeGeo, glowMat(color));
    g.add(center);

    const nodes = [center];
    const count = 7;
    for (let i = 0; i < count; i++) {
      const phi = Math.acos(1 - 2 * (i + 0.5) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 2.2;
      const node = new THREE.Mesh(nodeGeo, glowMat(color));
      node.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.sin(phi) * Math.sin(theta),
        r * Math.cos(phi)
      );
      g.add(node);
      nodes.push(node);
      const spoke = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), node.position]);
      g.add(new THREE.Line(spoke, lineMat(color, 0.55)));
    }
    for (let i = 1; i < nodes.length; i++) {
      const next = nodes[(i % (nodes.length - 1)) + 1];
      const edge = new THREE.BufferGeometry().setFromPoints([nodes[i].position, next.position]);
      g.add(new THREE.Line(edge, lineMat(color, 0.25)));
    }
    return g;
  }

  /* Data grid: 3x3x3 lattice of wireframe/solid cubes */
  function createDataGrid(color, position) {
    const g = makeGroup(position);
    const size = 0.45;
    const boxGeo = new THREE.BoxGeometry(size, size, size);
    const edgeGeo = new THREE.EdgesGeometry(boxGeo);
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          const pos = [x * 1.1, y * 1.1, z * 1.1];
          const wire = new THREE.LineSegments(edgeGeo, lineMat(color, 0.65));
          wire.position.set(...pos);
          g.add(wire);
          if ((x + y + z + 3) % 2 === 0) {
            const cube = new THREE.Mesh(boxGeo, glowMat(color, 0.55));
            cube.position.set(...pos);
            g.add(cube);
          }
        }
      }
    }
    return g;
  }

  /* Circuit board: base plate + component blocks + trace lines */
  function createCircuitBoard(color, position) {
    const g = makeGroup(position);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(4, 0.12, 4),
      new THREE.MeshStandardMaterial({ color: 0x12121f, metalness: 0.4, roughness: 0.6 })
    );
    g.add(base);

    const compGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const x = (Math.random() - 0.5) * 3.2;
      const z = (Math.random() - 0.5) * 3.2;
      pts.push([x, z]);
      const comp = new THREE.Mesh(compGeo, glowMat(color));
      comp.position.set(x, 0.2, z);
      g.add(comp);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const trace = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x1, 0.07, z1), new THREE.Vector3(x2, 0.07, z2),
      ]);
      g.add(new THREE.Line(trace, lineMat(color, 0.5)));
    }
    return g;
  }

  /* Wireframe globe with highlighted "connection" points */
  function createGlobe(color, position) {
    const g = makeGroup(position);
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(2, 22, 16),
      new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.45 })
    );
    g.add(sphere);
    for (let i = 0; i < 5; i++) {
      const phi = Math.random() * Math.PI;
      const theta = Math.random() * Math.PI * 2;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), glowMat(0xffffff));
      dot.position.set(
        2 * Math.sin(phi) * Math.cos(theta),
        2 * Math.cos(phi),
        2 * Math.sin(phi) * Math.sin(theta)
      );
      g.add(dot);
    }
    return g;
  }

  /* DNA-style double helix */
  function createHelix(color, position) {
    const g = makeGroup(position);
    const turns = 3, pointsPerTurn = 10, radius = 1.2, height = 4.5;
    const total = turns * pointsPerTurn;
    const sphereGeo = new THREE.SphereGeometry(0.12, 8, 8);
    for (let i = 0; i <= total; i++) {
      const angle = (i / pointsPerTurn) * Math.PI * 2;
      const y = (i / total) * height - height / 2;
      const p1 = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      const p2 = new THREE.Vector3(Math.cos(angle + Math.PI) * radius, y, Math.sin(angle + Math.PI) * radius);
      const s1 = new THREE.Mesh(sphereGeo, glowMat(color));
      s1.position.copy(p1);
      g.add(s1);
      const s2 = new THREE.Mesh(sphereGeo, glowMat(color));
      s2.position.copy(p2);
      g.add(s2);
      if (i % 3 === 0) {
        const rung = new THREE.BufferGeometry().setFromPoints([p1, p2]);
        g.add(new THREE.Line(rung, lineMat(color, 0.4)));
      }
    }
    return g;
  }

  /* Signal / broadcast rings */
  function createSignalRings(color, position) {
    const g = makeGroup(position);
    g.userData.rings = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1 + i * 0.8, 0.05, 8, 48),
        glowMat(color, 0.8 - i * 0.2)
      );
      g.add(ring);
      g.userData.rings.push(ring);
    }
    return g;
  }

  const PURPLE = 0x7c3aed, CYAN = 0x06b6d4, GREEN = 0x10b981, PINK = 0xd4537e;

  /* One tech-themed shape positioned near each section's camera stop */
  const shapes = [
    createAtom(PURPLE, [4, 1, -2]),             // hero
    createNetworkNodes(CYAN, [-5, -1, -22]),    // about
    createDataGrid(GREEN, [5, 2, -42]),         // skills
    createCircuitBoard(PURPLE, [-4, -2, -62]),  // projects
    createGlobe(CYAN, [4, 1, -82]),             // experience
    createHelix(PINK, [-5, 0, -102]),           // certificates
    createSignalRings(GREEN, [0, 0, -122]),     // contact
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
      s.rotation.x = t * 0.12 + i;
      s.rotation.y = t * 0.16 + i * 0.5;

      if (s.userData.electrons) {
        s.userData.electrons.forEach((e, idx) => {
          const speed = 0.8 + idx * 0.25;
          const angle = t * speed + e.userData.angle;
          const r = e.userData.radius;
          const tilt = e.userData.tilt;
          const lx = Math.cos(angle) * r;
          const ly = Math.sin(angle) * r;
          e.position.set(lx * Math.cos(tilt), ly, lx * Math.sin(tilt));
        });
      }
      if (s.userData.rings) {
        s.userData.rings.forEach((ring, idx) => {
          const scale = 1 + 0.15 * Math.sin(t * 1.5 + idx * 0.6);
          ring.scale.set(scale, scale, scale);
        });
      }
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
