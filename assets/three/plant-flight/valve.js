// Van màng vô trùng dựng bằng code (tách từ sanitary-valve/piece.js). 1 đơn vị = 10 cm.
export function buildValve(ctx, scene, keep) {
    const { THREE, kit } = ctx;
    const cm = 0.1;
    /* ---------- materials ---------- */
    const polished = keep(new THREE.MeshPhysicalMaterial({ color: 0xeef1f5, metalness: 1, roughness: 0.14, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 1.35 }));
    const brushedSteel = keep(kit.brushed(ctx, { color: '#d3d8df', roughness: 0.3, grain: 0.55, repeat: [3, 1] }));
    const darkSteel = keep(new THREE.MeshPhysicalMaterial({ color: 0x9aa3ae, metalness: 1, roughness: 0.32, envMapIntensity: 1.1 }));
    const ptfe = keep(new THREE.MeshPhysicalMaterial({ color: 0xf6f7f8, roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color(0xffffff), clearcoat: 0.1 }));
    const epdm = keep(new THREE.MeshPhysicalMaterial({ color: 0x1f4fd1, roughness: 0.62, clearcoat: 0.15 }));
    const gasketMat = keep(new THREE.MeshPhysicalMaterial({ color: 0x2f6bff, roughness: 0.5, clearcoat: 0.25, emissive: 0x0a2a8a, emissiveIntensity: 0.25 }));
    const wheelMat = keep(new THREE.MeshPhysicalMaterial({ color: 0x18233f, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.2 }));
    const capMat = keep(new THREE.MeshPhysicalMaterial({ color: 0x3d7bff, roughness: 0.25, clearcoat: 0.8, emissive: 0x1d4fd8, emissiveIntensity: 0.35 }));

    /* ---------- helpers ---------- */
    const V2 = (pts) => pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r) * cm, y * cm));
    const lathe = (pts, seg = 96) => keep(new THREE.LatheGeometry(V2(pts), seg));
    const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x * cm, y * cm, z * cm);
      parent.add(m); return m;
    };
    const cyl = (r1, r2, h, seg = 64) => keep(new THREE.CylinderGeometry(r1 * cm, r2 * cm, h * cm, seg));
    // a rounded square plate (the flanges and the diaphragm), w cm across, t cm thick, with 4 bolt holes
    const plate = (w, t, rad, holes = 0.42, bevel = 0.08) => {
      const s = new THREE.Shape(), h = w / 2, r = rad;
      s.moveTo((-h + r) * cm, -h * cm);
      s.lineTo((h - r) * cm, -h * cm); s.quadraticCurveTo(h * cm, -h * cm, h * cm, (-h + r) * cm);
      s.lineTo(h * cm, (h - r) * cm); s.quadraticCurveTo(h * cm, h * cm, (h - r) * cm, h * cm);
      s.lineTo((-h + r) * cm, h * cm); s.quadraticCurveTo(-h * cm, h * cm, -h * cm, (h - r) * cm);
      s.lineTo(-h * cm, (-h + r) * cm); s.quadraticCurveTo(-h * cm, -h * cm, (-h + r) * cm, -h * cm);
      if (holes) for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const p = new THREE.Path(); p.absarc(x * (h - 0.75) * cm, z * (h - 0.75) * cm, holes * cm, 0, Math.PI * 2, true); s.holes.push(p);
      }
      const g = new THREE.ExtrudeGeometry(s, { depth: (t - bevel * 2) * cm, bevelEnabled: true, bevelThickness: bevel * cm, bevelSize: bevel * cm, bevelSegments: 3, curveSegments: 16 });
      g.rotateX(-Math.PI / 2); g.translate(0, bevel * cm, 0);
      return keep(g);
    };

    const root = new THREE.Group();
    scene.add(root);
    const parts = {};
    const part = (name) => { const g = new THREE.Group(); g.name = name; root.add(g); parts[name] = g; return g; };

    /* ---------- body: horizontal tube, chamber, top flange ---------- */
    const body = part('body');
    const tube = mesh(cyl(1.25, 1.25, 12.4), polished, body); tube.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      // the clamp ferrule at each end: a taper into a flange
      const taper = mesh(lathe([[1.25, 0], [1.3, 0.3], [2.1, 0.75], [2.5, 0.85], [2.5, 1.25], [1.1, 1.25]], 72), polished, body, s * 5.0, 0, 0);
      taper.rotation.z = s * -Math.PI / 2;
    }
    mesh(lathe([[0, -2.0], [1.6, -2.0], [2.15, -1.6], [2.55, -0.6], [2.75, 0.6], [2.75, 1.55], [0, 1.55]]), polished, body);
    mesh(plate(6.8, 0.7, 1.1), polished, body, 0, 1.5, 0);
    // weld bead between chamber and tube, and a small leak-check port
    for (const s of [-1, 1]) { const b = mesh(keep(new THREE.TorusGeometry(1.3 * cm, 0.08 * cm, 10, 48)), darkSteel, body, s * 2.4, 0, 0); b.rotation.y = Math.PI / 2; }

    /* ---------- clamp sets left and right: gasket, ferrule stub, clamp ring ---------- */
    const clampSet = (s) => {
      const gasket = part(s < 0 ? 'gasketL' : 'gasketR');
      const g = mesh(keep(new THREE.TorusGeometry(1.85 * cm, 0.4 * cm, 20, 72)), gasketMat, gasket, s * 6.45, 0, 0);
      g.rotation.y = Math.PI / 2; g.scale.set(1, 1, 0.42);
      // the bead that sits in the ferrule groove
      const bead = mesh(keep(new THREE.TorusGeometry(1.85 * cm, 0.16 * cm, 12, 72)), gasketMat, gasket, s * 6.45, 0, 0);
      bead.rotation.y = Math.PI / 2;

      const stub = part(s < 0 ? 'stubL' : 'stubR');
      const st = mesh(lathe([[1.1, 0], [2.5, 0], [2.5, 0.4], [2.1, 0.5], [1.3, 0.95], [1.25, 1.2], [1.25, 4.6], [1.05, 4.6]], 72), polished, stub, s * 6.75, 0, 0);
      st.rotation.z = s * -Math.PI / 2;

      const clamp = part(s < 0 ? 'clampL' : 'clampR');
      const ring = mesh(keep(new THREE.TorusGeometry(2.85 * cm, 0.42 * cm, 14, 64, Math.PI * 1.78)), darkSteel, clamp, s * 6.45, 0, 0);
      ring.rotation.y = Math.PI / 2; ring.rotation.x = -Math.PI * 0.39;
      ring.scale.set(1, 1, 1.5);
      const wing = mesh(keep(new THREE.BoxGeometry(0.8 * cm, 1.6 * cm, 0.8 * cm)), darkSteel, clamp, s * 6.45, 3.2, 0.6);
      wing.rotation.x = 0.4;
      const nut = mesh(cyl(0.55, 0.55, 0.9, 6), polished, clamp, s * 6.45, 4.2, 0.95);
      nut.rotation.x = 0.4;
    };
    clampSet(-1); clampSet(1);

    /* ---------- diaphragm: PTFE face down, EPDM backing up, a stud ---------- */
    const dia = part('diaphragm');
    mesh(plate(6.4, 0.18, 1.0, 0.4, 0.05), ptfe, dia, 0, 2.2, 0);
    const back = mesh(plate(6.2, 0.26, 0.95, 0.4, 0.08), epdm, dia, 0, 2.38, 0);
    mesh(lathe([[0, 0], [1.9, 0], [1.2, 0.28], [0, 0.36]], 64), epdm, dia, 0, 2.62, 0);
    mesh(cyl(0.35, 0.35, 0.8, 24), polished, dia, 0, 3.2, 0);

    /* ---------- compressor ---------- */
    const comp = part('compressor');
    mesh(lathe([[0, 0], [2.3, 0], [2.4, 0.2], [2.0, 0.6], [1.4, 0.8], [1.4, 1.7], [0.6, 1.9], [0, 1.9]], 64), brushedSteel, comp, 0, 3.15, 0);

    /* ---------- bonnet: flange plate, brushed dome, bolt heads ---------- */
    const bonnet = part('bonnet');
    mesh(plate(6.8, 0.65, 1.1), polished, bonnet, 0, 2.64, 0);
    mesh(lathe([[2.9, 0], [3.0, 0.3], [2.85, 1.2], [2.45, 2.6], [1.85, 3.8], [1.45, 4.6], [1.4, 5.2], [1.1, 5.35], [0, 5.35]]), brushedSteel, bonnet, 0, 3.29, 0);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      mesh(cyl(0.5, 0.5, 0.45, 6), polished, bonnet, x * 2.65, 3.52, z * 2.65);
      mesh(cyl(0.22, 0.22, 2.0, 16), darkSteel, bonnet, x * 2.65, 2.6, z * 2.65);
    }

    /* ---------- spindle + handwheel + indicator ---------- */
    const wheel = part('handwheel');
    mesh(cyl(0.32, 0.32, 5.0, 24), polished, wheel, 0, 7.4, 0);
    mesh(lathe([[0.4, 0], [1.4, 0], [1.5, 0.2], [3.3, 0.35], [3.75, 0.6], [3.8, 0.95], [3.55, 1.25], [1.6, 1.35], [1.3, 1.9], [0.4, 1.9]], 96), wheelMat, wheel, 0, 8.75, 0);
    const ridgeGeo = keep(new THREE.BoxGeometry(0.22 * cm, 0.62 * cm, 0.5 * cm));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = mesh(ridgeGeo, wheelMat, wheel, Math.cos(a) * 3.82, 9.53, Math.sin(a) * 3.82);
      r.rotation.y = -a;
    }
    mesh(cyl(0.55, 0.6, 0.9, 32), capMat, wheel, 0, 11.05, 0);

    // vị trí từng chi tiết khi tách rời (cm)
    const plan = {
      body: [0, 0, 0], diaphragm: [0, 4.4, 0], compressor: [0, 8.6, 0], bonnet: [0, 12.4, 0], handwheel: [0, 17.2, 0],
      gasketL: [-3.2, 0, 0], gasketR: [3.2, 0, 0], stubL: [-7.4, 0, 0], stubR: [7.4, 0, 0], clampL: [-5.2, 3.2, 0], clampR: [5.2, 3.2, 0],
    };
    const names = Object.keys(plan);
    const explode = (k) => names.forEach((n, i) => {
      const lag = i * 0.02, e = kit.clamp((k - lag) / (1 - lag)), a = plan[n];
      parts[n].position.set(a[0] * e * cm, a[1] * e * cm, a[2] * e * cm);
    });
    return { root, parts, explode };
}
