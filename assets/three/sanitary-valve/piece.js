/*
  sanitary-valve — piece cho kit Three.js (assets/three/kit.js) của skill design-taste-frontend.

  Một van màng vô trùng cỡ DN25 dựng hoàn toàn bằng code (lathe, extrude, tube; kích thước tính bằng cm):
  thân van inox với hai đầu nối clamp, gioăng clamp, ống nối và vòng kẹp ở hai bên, màng van hai lớp,
  cụm nén, nắp van inox xước, ty van và tay vặn có nút chỉ vị trí.

  Khi trang tải: các chi tiết bay vào và ráp lại (khoảng 2 giây).
  Khi cuộn qua track: van tách ra theo trục đứng (nắp, cụm nén, màng) và trục ngang (gioăng, ống nối, kẹp),
  giữ ở trạng thái tách, rồi ráp lại ở cuối. Nhãn HTML [data-three-part] bám theo từng chi tiết.
  Tương tác: bấm giữ và kéo để xoay 360° (có quán tính), kéo dọc để nghiêng, nhấp đúp để đặt lại; phím ← → khi focus.

  Options (data-three-opts): spread (0.5–1.6), turn (độ xoay theo cuộn), hold ([từ, đến] tiến độ giữ trạng thái
  tách), shift (-0.4..0.4 bề ngang, đẩy van sang phải để chừa chỗ cho chữ), tilt (độ cúi camera), intro (true/false).
*/

export default {
  id: 'sanitary-valve',
  posterAt: 0.5,
  posterTime: 3,
  params: {
    spread: { default: 1, min: 0.5, max: 1.6 },
    turn: { default: 70, min: 0, max: 360 },
    hold: { default: [0.34, 0.74] },
    shift: { default: 0.2, min: -0.4, max: 0.4 },
    tilt: { default: 16, min: 0, max: 45 },
    intro: { default: true },
  },

  async mount(ctx) {
    const { THREE, scene, opts, kit } = ctx;
    const cm = 0.1;
    const disposables = [];
    const keep = (x) => { disposables.push(x); return x; };

    scene.environment = keep(kit.studioEnv(ctx, { preset: 'metal', warmth: 0.05, contrast: 1.15 }));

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

    /* ---------- shadow, lights ---------- */
    const shadow = kit.contactShadow(ctx, { size: 22 * cm, opacity: 0.55, squash: 0.7 });
    shadow.position.y = -3.6 * cm;
    scene.add(shadow);
    disposables.push(shadow.geometry, shadow.material, shadow.material.map);

    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-2, 3, 2.5); scene.add(key);
    const rim = new THREE.DirectionalLight(0x6f9cff, 2.4); rim.position.set(2.5, 1.2, -2.5); scene.add(rim);
    const under = new THREE.PointLight(0x2f6bff, 1.2, 4); under.position.set(0, -0.8, 0.6); scene.add(under);

    /* ---------- explode plan (cm) ---------- */
    const S = opts.spread;
    const plan = {
      body: [0, 0, 0],
      diaphragm: [0, 4.4, 0],
      compressor: [0, 8.6, 0],
      bonnet: [0, 12.4, 0],
      handwheel: [0, 17.2, 0],
      gasketL: [-3.2, 0, 0], gasketR: [3.2, 0, 0],
      stubL: [-7.4, 0, 0], stubR: [7.4, 0, 0],
      clampL: [-5.2, 3.2, 0], clampR: [5.2, 3.2, 0],
    };
    // intro: where each part comes from before it settles (wider, a little turned)
    const fly = {
      body: [0, -6, 0], diaphragm: [0, 14, 4], compressor: [0, 22, -3], bonnet: [0, 30, 2], handwheel: [0, 40, 0],
      gasketL: [-16, 4, 6], gasketR: [16, 4, -6], stubL: [-24, -2, 0], stubR: [24, -2, 0], clampL: [-14, 12, 0], clampR: [14, 12, 0],
    };
    const order = ['body', 'gasketL', 'gasketR', 'diaphragm', 'stubL', 'stubR', 'compressor', 'clampL', 'clampR', 'bonnet', 'handwheel'];

    /* ---------- camera ---------- */
    const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
    ctx.camera = camera;
    const tilt = (opts.tilt * Math.PI) / 180;

    /* ---------- labels ---------- */
    const labelOffset = { handwheel: [0, 10.2, 0], bonnet: [0, 6.5, 0], compressor: [0, 4.2, 0], diaphragm: [0, 2.6, 0], body: [0, -1.2, 0], gasketR: [6.45, 1.9, 0], gasketL: [-6.45, 1.9, 0], stubR: [9.5, 1.3, 0], stubL: [-9.5, 1.3, 0] };
    const labels = [...ctx.el.querySelectorAll('[data-three-part]')].map((el) => ({
      el, name: el.getAttribute('data-three-part'), side: el.getAttribute('data-three-side') === 'left' ? -1 : 1, pos: new THREE.Vector3(),
    })).filter((l) => parts[l.name]);
    const camRight = new THREE.Vector3();

    /* ---------- drag to turn (mouse, pen, touch) ----------
       Bấm giữ và kéo: xoay quanh trục đứng (360°, có quán tính); chuột kéo dọc để nghiêng ±25°.
       Chạm trên điện thoại: chỉ kéo ngang (touch-action: pan-y để cuộn dọc vẫn chạy).
       Nhấp đúp: về góc nhìn ban đầu. Phím ← → khi van đang được focus cũng xoay được. */
    const host = ctx.el;
    let yaw = 0, pitch = 0, vYaw = 0, vPitch = 0, dragging = false, lx = 0, ly = 0, lt = 0, pid = null, resetting = false;
    const PITCH = 0.44;
    host.style.touchAction = 'pan-y';
    host.tabIndex = 0;
    host.setAttribute('role', 'img');
    host.setAttribute('aria-roledescription', 'mô hình 3D xoay được');
    const onDown = (e) => {
      if (e.button !== 0 || e.target.closest('a, button')) return;
      dragging = true; resetting = false; pid = e.pointerId;
      lx = e.clientX; ly = e.clientY; lt = performance.now(); vYaw = vPitch = 0;
      host.setPointerCapture?.(e.pointerId);
      host.classList.add('is-dragging', 'was-dragged');
    };
    const onDrag = (e) => {
      if (!dragging || e.pointerId !== pid) return;
      const now = performance.now(), dts = Math.max(0.008, (now - lt) / 1000);
      const k = 5.2 / Math.max(320, host.clientWidth);           // a drag across the host turns about 1.6 turns
      const dYaw = (e.clientX - lx) * k * Math.PI;
      const dPitch = e.pointerType === 'touch' ? 0 : (e.clientY - ly) * k * 1.4;
      yaw += dYaw; pitch = kit.clamp(pitch + dPitch, -PITCH, PITCH);
      vYaw = kit.lerp(vYaw, dYaw / dts, 0.5); vPitch = kit.lerp(vPitch, dPitch / dts, 0.5);
      lx = e.clientX; ly = e.clientY; lt = now;
    };
    const onUp = (e) => {
      if (!dragging || e.pointerId !== pid) return;
      dragging = false; pid = null;
      if (performance.now() - lt > 80) vYaw = vPitch = 0;         // held still before letting go: no throw
      host.classList.remove('is-dragging');
    };
    const onReset = () => { resetting = true; vYaw = vPitch = 0; };
    const onKey = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { vYaw = (e.key === 'ArrowLeft' ? -1 : 1) * 3.2; host.classList.add('was-dragged'); e.preventDefault(); }
      if (e.key === 'Home') onReset();
    };
    host.addEventListener('pointerdown', onDown);
    host.addEventListener('pointermove', onDrag);
    host.addEventListener('pointerup', onUp);
    host.addEventListener('pointercancel', onUp);
    host.addEventListener('dblclick', onReset);
    host.addEventListener('keydown', onKey);

    const [h0, h1] = opts.hold;

    return {
      frame(t, dt, still) {
        const p = ctx.p;
        // scroll explode: apart by h0, held, together again by the end
        const eScroll = kit.ease.inOut(kit.smooth(0.08, h0, p)) * (1 - kit.ease.inOut(kit.smooth(h1, 0.96, p)));
        // intro: parts fly in over ~2.2 s
        const intro = opts.intro && !still ? kit.clamp(t / 2.2) : 1;

        order.forEach((n, i) => {
          const lag = Math.abs(i - 5) * 0.035;
          const e = kit.clamp((eScroll - lag) / (1 - lag)) * S;
          const ti = kit.ease.out(kit.clamp((intro * 1.35) - i * 0.035));
          const a = plan[n], f = fly[n];
          parts[n].position.set(
            (a[0] * e + f[0] * (1 - ti)) * cm,
            (a[1] * e + f[1] * (1 - ti)) * cm,
            (a[2] * e + f[2] * (1 - ti)) * cm,
          );
          parts[n].rotation.y = (1 - ti) * (i % 2 ? 1.4 : -1.4);
        });

        // turn: a three-quarter view, turning with the scroll, a slow breath, and the visitor's drag
        if (!still && !dragging) {
          if (resetting) {
            const back = 1 - Math.exp(-dt * 6);
            const target = Math.round(yaw / (Math.PI * 2)) * Math.PI * 2;   // the nearest whole turn: no long unwind
            yaw += (target - yaw) * back; pitch += (0 - pitch) * back;
            if (Math.abs(target - yaw) < 0.002 && Math.abs(pitch) < 0.002) { yaw = 0; pitch = 0; resetting = false; }
          } else {
            yaw += vYaw * dt; pitch = kit.clamp(pitch + vPitch * dt, -PITCH, PITCH);
            const damp = Math.exp(-dt * 2.6);                              // the throw slows over about a second
            vYaw *= damp; vPitch *= damp;
          }
        }
        const spin = (1 - kit.ease.out(intro)) * -2.2;
        const idle = dragging || Math.abs(vYaw) > 0.05 ? 0 : 0.06 * Math.sin(t * 0.35);
        root.rotation.y = -0.62 + (opts.turn * Math.PI / 180) * p + idle + spin + yaw;
        root.rotation.x = pitch;

        // fit the current extent into the frame
        const eFit = Math.max(eScroll * S, 0);
        const top = 11.5 + 17.2 * eFit, bottom = -3.6;
        const halfW = 11.8 + 7.4 * eFit;
        const mid = (top + bottom) / 2;
        root.position.y = -mid * cm;
        shadow.position.y = (bottom - mid) * cm;
        const vfov = (camera.fov * Math.PI) / 180;
        const phone = camera.aspect < 0.8;
        const fillH = phone ? 0.6 : 0.8, fillW = phone ? 0.92 : 0.58;
        const need = Math.max(((top - bottom) * cm) / fillH, (halfW * 2 * cm) / fillW / Math.max(0.3, camera.aspect));
        const dist = need / 2 / Math.tan(vfov / 2) + 0.4;
        camera.position.set(0, Math.sin(tilt) * dist, Math.cos(tilt) * dist);
        camera.lookAt(0, 0, 0);
        if (phone) camera.setViewOffset(ctx.w, ctx.h, 0, ctx.h * 0.2, ctx.w, ctx.h);
        else if (opts.shift) camera.setViewOffset(ctx.w, ctx.h, -opts.shift * ctx.w, 0, ctx.w, ctx.h);
        else camera.clearViewOffset();
        camera.updateMatrixWorld();

        // labels: beside their part, shown once the parts are apart
        camRight.setFromMatrixColumn(camera.matrixWorld, 0);
        const show = kit.smooth(0.72, 0.95, eScroll) * (intro >= 1 ? 1 : 0);
        for (const l of labels) {
          const o = labelOffset[l.name] || [0, 0, 0];
          l.pos.set(o[0] * cm, o[1] * cm, o[2] * cm);
          parts[l.name].localToWorld(l.pos);
          if (!l.name.startsWith('gasket') && !l.name.startsWith('stub')) l.pos.addScaledVector(camRight, l.side * 4.6 * cm);
          l.show = show;
        }
        kit.placeLabels(ctx, labels);
      },
      destroy() {
        host.removeEventListener('pointerdown', onDown);
        host.removeEventListener('pointermove', onDrag);
        host.removeEventListener('pointerup', onUp);
        host.removeEventListener('pointercancel', onUp);
        host.removeEventListener('dblclick', onReset);
        host.removeEventListener('keydown', onKey);
        for (const d of disposables) { d?.userData?.dispose?.(); d?.dispose?.(); }
      },
    };
  },
};
