/*
  plant-flight — một chuyến bay camera liền mạch theo thao tác cuộn, dựng hoàn toàn bằng code (không tải model/ảnh):
  trên mây lúc bình minh → nhà máy → xuyên cửa kính vào phòng sạch → van màng tách rời → vào lòng ống nước → dây chuyền lọ thuốc.
  Không có nhãn trên mô hình. Trong cảnh van: bấm giữ và kéo để xoay van, nhấp đúp để đặt lại.
  Đơn vị: mét (cảnh nhà máy). Camera bay theo hướng -z.
*/
import { buildValve } from './valve.js';

// mốc tiến độ cuộn: hai chỗ chuyển không gian
const CUT_PIPE = 0.7, CUT_LINE = 0.82;
const VALVE_Z = -46, VALVE_Y = 2.35;

// [p, x,y,z camera, x,y,z điểm nhìn, fov]
const PATH_PLANT = [
  [0.00, 0, 60, 250, 6, 52, 100, 46],
  [0.06, 0, 55, 222, 4, 46, 90, 46],
  [0.12, 0, 38, 172, 0, 28, 60, 46],
  [0.18, 0, 21, 118, 0, 12, 0, 44],
  [0.25, 0, 8, 62, 0, 7.5, 0, 42],
  [0.31, 0, 3.6, 14, 0, 3.6, -20, 46],
  [0.35, 0, 3.0, -5, 0.4, 3.0, -30, 52],
  [0.42, -0.9, 2.5, -20, 0.8, 2.6, -42, 50],
  [0.475, -0.6, 2.9, -39.6, 0.0, 2.75, VALVE_Z, 36],
  [0.54, -0.4, 3.75, -38.7, -0.05, 3.5, VALVE_Z, 35],
  [0.60, 0.1, 3.6, -38.9, 0, 3.45, VALVE_Z, 35],
  [0.655, 0, 2.45, -42.6, 0, VALVE_Y, VALVE_Z, 38],
  [0.70, 0, VALVE_Y, VALVE_Z + 1.21, 0, VALVE_Y, VALVE_Z, 50],
];
const PATH_LINE = [
  [0.82, 0.3, 0.50, 3.6, 0.36, 0.44, -4, 50],
  [0.88, 0.3, 0.62, -2.6, 0.2, 0.42, -10, 50],
  [0.94, 0.1, 1.35, -8.8, 0, 0.45, -17, 48],
  [1.00, 0.0, 2.1, -14.2, 0, 0.5, -22.5, 46],
];
// nội suy Hermite qua các mốc, tiếp tuyến theo sai phân: camera không khựng lại ở mốc nào
function along(keys, p, out) {
  const n = keys.length;
  p = Math.min(keys[n - 1][0], Math.max(keys[0][0], p));
  let i = 0; while (i < n - 2 && p > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (p - a[0]) / h, u2 = u * u, u3 = u2 * u;
  const z = keys[i - 1] || a, c = keys[i + 2] || b;
  for (let k = 1; k <= 7; k++) {
    const d = (b[k] - a[k]) / h;
    let m0 = z === a ? d : (d + (a[k] - z[k]) / (a[0] - z[0])) / 2;
    let m1 = c === b ? d : (d + (c[k] - b[k]) / (c[0] - b[0])) / 2;
    // chặn vọt lố
    const lim = 3 * Math.abs(d);
    m0 = Math.sign(m0) === Math.sign(d) ? Math.sign(m0) * Math.min(Math.abs(m0), lim) : 0;
    m1 = Math.sign(m1) === Math.sign(d) ? Math.sign(m1) * Math.min(Math.abs(m1), lim) : 0;
    out[k - 1] = (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * h * m1;
  }
  return out;
}

const NOISE = /* glsl */`
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<6;i++){ s += a*vnoise(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 7.3; a *= .5; } return s; }
`;
const SKY = /* glsl */`
  const vec3 SUN = vec3(0.1772, 0.0935, -0.9797);
  vec3 sky(vec3 d){
    float h = max(d.y, 0.);
    vec3 c = mix(vec3(.98,.55,.33), vec3(.50,.47,.60), smoothstep(0., .12, h));
    c = mix(c, vec3(.10,.20,.46), smoothstep(.07, .34, h));
    c = mix(c, vec3(.018,.05,.17), smoothstep(.28, .8, h));
    float s = max(dot(d, SUN), 0.);
    float side = smoothstep(.2, 1., s);
    c *= mix(.62, 1.08, side);
    c += vec3(1., .62, .32) * (pow(s, 18.) * .30 + pow(s, 160.) * .4);
    c += vec3(1., .88, .68) * (pow(s, 1800.) * 1.8 + smoothstep(.99962, .9998, s) * 5.);
    return c;
  }
`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';

export default {
  id: 'plant-flight',
  posterAt: 0,
  posterTime: 0,
  params: {},

  async mount(ctx) {
    const { THREE, scene, renderer, kit } = ctx;
    const { smooth, clamp, lerp } = kit;
    const phone = Math.min(innerWidth, innerHeight) < 600;
    const trash = [];
    const keep = (x) => { trash.push(x); return x; };
    const rnd = kit.rng(21);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;

    const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 2400);
    ctx.camera = camera;
    scene.fog = new THREE.Fog(0x8a86a0, 60, 900);

    /* ================= môi trường phản chiếu của phòng sạch ================= */
    const env = (() => {
      const room = new THREE.Scene();
      const add = (w, h, d, x, y, z, r, g, b) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide }));
        m.position.set(x, y, z); room.add(m);
      };
      add(20, 10, 40, 0, 0, 0, 0.12, 0.16, 0.25);
      add(20, 0.1, 40, 0, -4.8, 0, 0.05, 0.075, 0.12);
      for (const x of [-4.5, 0, 4.5]) add(0.9, 0.1, 36, x, 4.8, 0, 7, 7.6, 8.4);
      add(0.1, 4.5, 30, 9.8, 0.5, 0, 1.9, 1.25, 0.85);      // dải cửa sổ bình minh bên phải
      add(0.1, 7, 1.2, -9.8, 0, 6, 4, 5, 6.6);
      add(0.1, 7, 0.8, -9.8, 0, -7, 3, 4, 5.6);
      add(4, 7, 0.1, -3, 0.5, 19.5, 2.6, 2.9, 3.3);
      const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(room, 0.012).texture;
      pm.dispose(); room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      return keep(t);
    })();
    scene.environment = env;

    /* ================= vật liệu dùng chung ================= */
    const std = (o) => keep(new THREE.MeshStandardMaterial(o));
    const steel = std({ color: 0xdfe4ea, metalness: 1, roughness: 0.2 });
    const satin = keep(kit.brushed(ctx, { color: '#cdd3da', roughness: 0.34, grain: 0.35, repeat: [4, 2], envMapIntensity: 1.05 }));
    const white = std({ color: 0xe9edf3, roughness: 0.55 });
    const navy = std({ color: 0x20409a, roughness: 0.4 });
    const dark = std({ color: 0x141d30, roughness: 0.5, metalness: 0.3 });
    const glow = (r, g, b) => keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), fog: false }));
    const lamp = glow(2.6, 2.8, 3.1);
    const box = keep(new THREE.BoxGeometry(1, 1, 1));
    const cylG = keep(new THREE.CylinderGeometry(1, 1, 1, 24));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
    // gom nhiều khối cùng hình vào một lệnh vẽ: list = [x,y,z, sx,sy,sz, rx?,ry?,rz?]
    const many = (geo, mat, list, parent) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((a, i) => {
        Q.setFromEuler(E3.set(a[6] || 0, a[7] || 0, a[8] || 0));
        m.setMatrixAt(i, M.compose(P3.set(a[0], a[1], a[2]), Q, S3.set(a[3], a[4], a[5])));
      });
      m.computeBoundingSphere(); parent.add(m); keep(m); return m;
    };
    const canvasTex = (w, h, draw, srgb = true) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const t = keep(new THREE.CanvasTexture(c)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    };
    // bản lật qua mặt sàn y = 0, nhìn xuyên lớp sàn bán trong: phản chiếu thật, không cần render lần hai
    const mirrored = (g) => { const r = g.clone(true); r.scale.y = -1; const w = new THREE.Group(); w.add(r); return w; };

    /* ================= 1. bầu trời, nước, mây ================= */
    const outside = new THREE.Group(); scene.add(outside);
    const uT = { value: 0 };
    const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(1500, 48, 32)), keep(new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d; ${NOISE} ${SKY} void main(){ vec3 n = normalize(d); vec3 c = sky(n);
        float w = fbm(vec2(n.x*3.2, n.y*17.) + 3.); float b = smoothstep(.46,.74,w) * smoothstep(.02,.09,n.y) * smoothstep(.42,.14,n.y);
        c = mix(c, c*.72 + vec3(.34,.20,.17), b*.55); c += (hash(gl_FragCoord.xy)-.5)*.006;
        gl_FragColor = vec4(c,1.); ${OUT} }`,
    })));
    dome.renderOrder = -10; outside.add(dome);

    const water = new THREE.Mesh(keep(new THREE.PlaneGeometry(2800, 2800)), keep(new THREE.ShaderMaterial({
      uniforms: { t: uT },
      vertexShader: 'varying vec3 w; void main(){ vec4 q = modelMatrix * vec4(position,1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: `varying vec3 w; uniform float t; ${NOISE} ${SKY}
        void main(){ vec3 v = w - cameraPosition; float L = length(v); v /= L; float k = 1. / (1. + L*.006);
          vec2 p = w.xz; float e = .35;
          vec2 a = p*vec2(.16,.42) + vec2(t*.10, t*.22), b = p*vec2(.6,1.3) - vec2(t*.3, t*.15);
          float n0 = vnoise(a) + .45*vnoise(b), nx = vnoise(a+vec2(e,0)) + .45*vnoise(b+vec2(e,0)), nz = vnoise(a+vec2(0,e)) + .45*vnoise(b+vec2(0,e));
          vec3 n = normalize(vec3((n0-nx)*.20, 1., (n0-nz)*.34) * vec3(k+.25,1.,k+.25));
          vec3 r = reflect(v, n); r.y = abs(r.y);
          float f = .06 + .94*pow(1. - max(dot(-v, n), 0.), 4.);
          vec3 c = mix(vec3(.012,.035,.085), min(sky(r), vec3(2.2)), clamp(f, 0., .92));
          c = mix(c, sky(normalize(vec3(v.x, .012, v.z)))*.85, smoothstep(350., 1300., L));
          gl_FragColor = vec4(c,1.); ${OUT} }`,
    })));
    water.rotation.x = -Math.PI / 2; water.position.y = -0.7; outside.add(water);

    // dãy đồi xa
    const hill = (z, h, seed, r, g, b) => {
      const n = kit.noise2(seed), s = new THREE.Shape(); s.moveTo(-1100, -4);
      for (let i = 0; i <= 160; i++) { const x = -1100 + i * 13.75, away = 0.35 + 0.65 * Math.min(1, Math.abs(x) / 260); s.lineTo(x, h * away * (0.35 + 0.65 * Math.abs(n(i * 0.09, 1.3))) + 1.2 * Math.abs(n(i * 0.8, 4))); }
      s.lineTo(1100, -4);
      const m = new THREE.Mesh(keep(new THREE.ShapeGeometry(s)), glow(r, g, b)); m.position.z = z; outside.add(m);
    };
    hill(-760, 70, 3, 0.30, 0.19, 0.20); hill(-520, 38, 8, 0.10, 0.085, 0.13);

    // mây: 4 cụm mây vẽ một lần bằng shader vào một texture, rồi trải thành nhiều tấm
    const cloudRT = keep(new THREE.WebGLRenderTarget(phone ? 1024 : 2048, phone ? 1024 : 2048, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.UnsignedByteType }));
    {
      const s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const m = new THREE.ShaderMaterial({ depthTest: false, blending: THREE.NoBlending,
        vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy,0.,1.); }',
        fragmentShader: `varying vec2 u; ${NOISE}
          float dens(vec2 q, float id){ vec2 c = q - .5; c.y *= 1.55; if(c.y < 0.) c.y *= 1.5;
            float body = 1. - length(c)*2.15; vec2 w = q*4.2 + id*17.; float n = fbm(w + 1.1*vec2(fbm(w+3.), fbm(w+9.)));
            return smoothstep(.02, .62, body + (n-.5)*1.5) * smoothstep(0., .16, .5 - max(abs(q.x-.5), abs(q.y-.5))); }
          void main(){ vec2 g = floor(u*2.), q = fract(u*2.); float id = g.x + g.y*2.; float d = dens(q,id), sh = 0.;
            for(int i=1;i<=6;i++) sh += dens(q + vec2(.18,.98)*float(i)*.028, id);
            float lit = exp(-sh*.62); gl_FragColor = vec4(lit, .5 + .5*(q.y-.5), 0., d); }` });
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); s.add(q);
      renderer.setRenderTarget(cloudRT); renderer.render(s, c); renderer.setRenderTarget(null);
      q.geometry.dispose(); m.dispose();
    }
    const clouds = (() => {
      const L = [];
      const put = (x, y, z, s) => L.push([x, y, z, s, Math.floor(rnd() * 4), rnd() < 0.5 ? -1 : 1]);
      // biển mây: dày ở dưới tầm mắt, thưa dần về xa
      for (let i = 0; i < 46; i++) { const z = 200 - 330 * Math.pow(rnd(), 1.1); put((rnd() - 0.5) * (170 + (200 - z) * 1.3), 25 + rnd() * 9, z, 62 + rnd() * 52); }
      // hai vách mây để bay xuyên qua
      for (let i = 0; i < 13; i++) { const z = 192 - i * 5.6; put((i % 2 ? 1 : -1) * (13 + rnd() * 24), 27 + (z - 110) * 0.13 + rnd() * 12, z, 38 + rnd() * 22); }
      put(-6, 27, 141, 46); put(9, 24, 130, 44);
      L.sort((a, b) => a[2] - b[2]);
      const g = new THREE.InstancedBufferGeometry(); const pl = new THREE.PlaneGeometry(1, 1);
      g.index = pl.index; g.setAttribute('position', pl.attributes.position); g.setAttribute('uv', pl.attributes.uv);
      g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((c) => c.slice(0, 4))), 4));
      g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((c) => c.slice(4))), 2));
      g.instanceCount = L.length; keep(g);
      const m = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: cloudRT.texture }, t: uT, gone: { value: 0 } },
        vertexShader: `attribute vec4 a; attribute vec2 b; varying vec2 u; varying float fade; varying vec3 w; uniform float t;
          void main(){ vec2 q = uv; if(b.y<0.) q.x = 1.-q.x; u = (q + vec2(mod(b.x,2.), floor(b.x*.5))) * .5;
            vec3 p = a.xyz + vec3(position.x*a.w*1.5 + sin(t*.05+a.z)*3., position.y*a.w*.8, 0.); w = p;
            float d = cameraPosition.z - a.z; fade = smoothstep(1.5, 26., d);
            gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }`,
        fragmentShader: `varying vec2 u; varying float fade; varying vec3 w; uniform sampler2D map; uniform float gone; ${SKY}
          void main(){ vec4 c = texture2D(map, u); vec3 v = normalize(w - cameraPosition); float s = pow(max(dot(v, SUN),0.), 5.);
            vec3 shade = mix(vec3(.055,.085,.20), vec3(.17,.14,.24), s), lit = mix(vec3(.50,.43,.55), vec3(1.25,.70,.42), s);
            vec3 col = mix(shade, lit, c.r*1.05); col += vec3(1.,.5,.22)*s*(1.-c.a)*.35;
            float L = length(w - cameraPosition); col = mix(col, sky(normalize(vec3(v.x,.02,v.z)))*.8, smoothstep(140., 460., L)*.75);
            gl_FragColor = vec4(col, c.a*fade*(1.-gone)*.96); ${OUT} }` }));
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; outside.add(mesh); return mesh;
    })();

    /* ================= 2. nhà máy ================= */
    const plant = new THREE.Group();
    {
      const slab = std({ color: 0xc9d2e2, roughness: 0.6 });
      const mull = std({ color: 0x2a3550, roughness: 0.45, metalness: 0.5 });
      // mặt kính: mỗi ô một độ sáng, ô nào có người làm việc thì sáng đèn
      const pane = (cols, rows, lit) => canvasTex(cols * 32, rows * 96, (g) => {
        for (let j = 0; j < rows; j++) {
          let on = false, k = 1, left = 0;
          for (let i = 0; i < cols; i++) {
            if (left-- <= 0) { on = rnd() < lit; k = 0.55 + rnd() * 0.45; left = 2 + Math.floor(rnd() * 4); }   // mỗi phòng rộng vài ô kính
            const x = i * 32, y = j * 96, gr = g.createLinearGradient(0, y, 0, y + 96), c = (r, q, b) => `rgb(${r * k | 0},${q * k | 0},${b * k | 0})`;
            if (on) { gr.addColorStop(0, c(255, 214, 158)); gr.addColorStop(0.3, c(206, 148, 92)); gr.addColorStop(1, c(74, 54, 52)); }
            else { const n = rnd() * 5; gr.addColorStop(0, `rgb(${38 + n},${54 + n},${92 + n})`); gr.addColorStop(1, `rgb(${15 + n},${24 + n},${48 + n})`); }
            g.fillStyle = gr; g.fillRect(x, y, 32, 96);
            if (on) { g.fillStyle = c(255, 244, 222); g.fillRect(x + 5, y + 8, 22, 3); g.fillStyle = 'rgba(22,20,34,.5)'; const h = 14 + rnd() * 20; g.fillRect(x, y + 96 - h, 32, h); }
          }
        }
      });
      const face = (w, h, x, y, z, cols, rows, lit) => {
        const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(new THREE.MeshBasicMaterial({ map: pane(cols, rows, lit) }))); m.position.set(x, y, z); plant.add(m);
      };
      const slabs = [], mulls = [], bodies = [];
      // hai cánh, sảnh kính ở giữa rộng 14 m
      for (const s of [-1, 1]) {
        face(31, 11.4, s * 22.5, 5.9, 0, 26, 3, 0.5);
        bodies.push([s * 22.5, 6, -14.2, 31, 12, 28]);
        for (const y of [0.15, 4.0, 7.9, 11.8]) slabs.push([s * 22.9, y, 0.2, 32.2, y > 11 ? 0.55 : 0.3, 3.0]);
        for (let i = 0; i <= 26; i++) mulls.push([s * (7 + i * 1.19), 5.9, 0.12, 0.07, 11.6, 0.16]);
        // khối kỹ thuật lùi phía sau
        face(20, 4.4, s * 20, 14.4, -7, 18, 1, 0.4); bodies.push([s * 20, 14.4, -14.1, 20, 4.4, 14]); slabs.push([s * 20, 16.8, -12, 21.5, 0.4, 14]);
        // vách đá trắng ôm lấy sảnh
        slabs.push([s * 7.25, 7.2, 0.4, 0.7, 14.4, 4.2]);
      }
      slabs.push([0, 14.2, 0.4, 15.2, 0.7, 4.2]);
      for (let i = -3; i <= 3; i++) if (Math.abs(i) !== 0) mulls.push([i * 2 - Math.sign(i), 6.9, 0.0, 0.08, 13.8, 0.2]);
      mulls.push([0, 5.6, 0, 14, 0.12, 0.2], [0, 9.8, 0, 14, 0.1, 0.2]);
      many(box, slab, slabs, plant); many(box, mull, mulls, plant); many(box, dark, bodies, plant);
      // phần trên của sảnh: tường sáng trong kính + tên công ty
      const sign = canvasTex(1024, 256, (g, W, H) => {
        const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#24365f'); gr.addColorStop(1, '#5d6f98'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      });
      const up = new THREE.Mesh(keep(new THREE.PlaneGeometry(14, 6.9)), keep(new THREE.MeshBasicMaterial({ map: sign }))); up.position.set(0, 10.4, -1.2); plant.add(up);
      const nameT = canvasTex(1024, 200, (g, W, H) => { g.fillStyle = '#fff'; g.font = `800 150px ${kit.pageFont(ctx.el).family}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('REPASSA', W / 2, H / 2 + 8); });
      const name = new THREE.Mesh(keep(new THREE.PlaneGeometry(11, 2.15)), keep(new THREE.MeshBasicMaterial({ map: nameT, transparent: true, depthWrite: false }))); name.position.set(0, 12.1, 0.35); plant.add(name);
      // bồn chứa ngoài trời
      const silo = keep(new THREE.LatheGeometry([[0.001, 0], [2.1, 0], [2.1, 10], [1.8, 10.9], [1, 11.5], [0.001, 11.7]].map(([x, y]) => new THREE.Vector2(x, y)), 40));
      many(silo, satin, [[43, 0, -3, 1, 1, 1], [48, 0, -4, 1, 1.12, 1], [53, 0, -3, 1, 0.92, 1], [-43, 0, -3, 1, 0.9, 1], [-48, 0, -4, 1, 1.05, 1]], plant);
      many(cylG, steel, [[48, 11.2, -1.2, 0.16, 12, 0.16, 0, 0, Math.PI / 2], [-45.5, 9.4, -1.2, 0.16, 7, 0.16, 0, 0, Math.PI / 2]], plant);
      outside.add(plant, mirrored(plant));
      // quảng trường ướt trước nhà máy
      const plaza = new THREE.Mesh(keep(new THREE.PlaneGeometry(124, 46)), std({ color: 0x0d1526, roughness: 0.32, metalness: 0.1, transparent: true, opacity: 0.78 }));
      plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, 0, 23); outside.add(plaza);
      const edge = []; for (const s of [-1, 1]) for (let i = 0; i < 11; i++) edge.push([s * 5.2, 0.06, 4 + i * 3.8, 0.12, 0.08, 1.7]);
      many(box, glow(2.6, 1.9, 1.15), edge, outside);
    }
    const sunL = new THREE.DirectionalLight(0xffb27a, 2.2); sunL.position.set(60, 40, -200); scene.add(sunL);
    const keyL = new THREE.DirectionalLight(0xdfeaff, 0.9); keyL.position.set(-3, 6, 5); scene.add(keyL);

    // kính sảnh: camera xuyên qua
    const glass = new THREE.Mesh(keep(new THREE.PlaneGeometry(14, 13.8)), keep(new THREE.MeshBasicMaterial({ color: 0x8fb4e6, transparent: true, opacity: 0.14, depthWrite: false, fog: false })));
    glass.position.set(0, 6.9, 0.05); outside.add(glass);

    /* ================= 3. phòng sạch ================= */
    const hall = new THREE.Group(); scene.add(hall);
    const HL = 58, HW = 6.9, HH = 6.8;
    const hallIn = new THREE.Group();
    {
      const wallT = canvasTex(1024, 512, (g, W, H) => {
        const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#d3def0'); gr.addColorStop(0.35, '#8fa2c2'); gr.addColorStop(1, '#465a80'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(20,34,66,.35)'; for (let i = 0; i < 4; i++) g.fillRect(i * 256, 0, 3, H); g.fillRect(0, H * 0.62, W, 3);
        g.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 4; i++) g.fillRect(i * 256 + 3, 0, 2, H);
      });
      wallT.wrapS = THREE.RepeatWrapping; wallT.repeat.x = 6;
      const wall = std({ map: wallT, roughness: 0.42, envMapIntensity: 0.55 });
      const wg = keep(new THREE.PlaneGeometry(HL, HH));
      const wl = new THREE.Mesh(wg, wall); wl.rotation.y = Math.PI / 2; wl.position.set(-HW, HH / 2, -HL / 2); hallIn.add(wl);
      const wr = new THREE.Mesh(wg, wall); wr.rotation.y = -Math.PI / 2; wr.position.set(HW, HH / 2, -HL / 2); hallIn.add(wr);
      // cửa sổ dài bên phải: bình minh ngoài kia
      const dawn = canvasTex(1024, 256, (g, W, H) => {
        const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#5f86c4'); gr.addColorStop(0.45, '#d9b3a4'); gr.addColorStop(0.72, '#ffc98a'); gr.addColorStop(0.78, '#7a6376'); gr.addColorStop(1, '#2b3a5e'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(38,40,66,.75)'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, H * (0.76 - 0.05 * Math.sin(x * 0.011) - 0.025 * Math.sin(x * 0.05 + 1))); g.lineTo(W, H); g.fill();
      });
      const win = new THREE.Mesh(keep(new THREE.PlaneGeometry(HL - 8, 3.1)), keep(new THREE.MeshBasicMaterial({ map: dawn, color: new THREE.Color(1.5, 1.4, 1.35) }))); win.rotation.y = -Math.PI / 2; win.position.set(HW - 0.03, 3.4, -HL / 2); hallIn.add(win);
      const fr = []; for (let i = 0; i <= 14; i++) fr.push([HW - 0.07, 3.4, -4 - i * ((HL - 8) / 14), 0.16, 3.3, 0.12]); fr.push([HW - 0.07, 5.0, -HL / 2, 0.2, 0.14, HL - 8], [HW - 0.07, 1.8, -HL / 2, 0.3, 0.14, HL - 8]);
      many(box, dark, fr, hallIn);
      // trần và dải đèn
      const ceil = new THREE.Mesh(keep(new THREE.PlaneGeometry(HW * 2, HL)), std({ color: 0x8d9ab4, roughness: 0.8, envMapIntensity: 0.5 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, HH, -HL / 2); hallIn.add(ceil);
      const li = [], tr = []; for (let i = 0; i < 12; i++) for (const x of [-3.4, 0, 3.4]) { li.push([x, HH - 0.05, -3 - i * 4.75, 0.42, 0.05, 3.7]); }
      for (let i = 0; i <= 12; i++) tr.push([0, HH - 0.09, -0.6 - i * 4.75, HW * 2, 0.16, 0.14]);
      many(box, lamp, li, hallIn); many(box, white, tr, hallIn);
      // tường cuối: vòm sáng sau van
      const endT = canvasTex(512, 256, (g, W, H) => { g.fillStyle = '#33456b'; g.fillRect(0, 0, W, H); const r = g.createRadialGradient(W / 2, H * 0.55, 8, W / 2, H * 0.55, W * 0.42); r.addColorStop(0, '#dbe8fb'); r.addColorStop(0.4, '#7f9bcb'); r.addColorStop(1, 'rgba(51,69,107,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H); });
      const end = new THREE.Mesh(keep(new THREE.PlaneGeometry(HW * 2, HH)), keep(new THREE.MeshBasicMaterial({ map: endT, color: 0xb8c6de }))); end.position.set(0, HH / 2, -HL); hallIn.add(end);

      // nan đứng trên tường cuối, hắt sáng từ giữa
      const fins = []; for (let i = 0; i < 46; i++) fins.push([-6.75 + i * 0.3, HH / 2, -HL + 0.16, 0.07, HH, 0.3]);
      many(box, std({ color: 0x7c92bd, roughness: 0.5 }), fins, hallIn);

      // bồn inox
      const tank = keep(new THREE.LatheGeometry([[0.001, 0.75], [0.25, 0.76], [0.8, 0.95], [1.12, 1.22], [1.2, 1.45], [1.2, 1.5], [1.225, 1.52], [1.225, 1.58], [1.2, 1.6], [1.2, 3.55], [1.225, 3.57], [1.225, 3.63], [1.2, 3.65], [1.2, 3.75], [1.1, 4.0], [0.78, 4.25], [0.3, 4.38], [0.001, 4.4]].map(([x, y]) => new THREE.Vector2(x, y)), 64));
      const dish = keep(new THREE.LatheGeometry([[0.001, 0.14], [0.2, 0.13], [0.33, 0.06], [0.38, 0], [0.38, -0.12]].map(([x, y]) => new THREE.Vector2(x, y)), 32));
      const tanks = [], legs = [], pipes = [], dishes = [], hubs = [], joints = [], panels = [], screens = [];
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
        const x = s * 4.55, z = -8.5 - i * 5.6 - (s > 0 ? 1.2 : 0), k = [1, 0.86, 1.06, 0.92, 1][i];
        tanks.push([x, 0, z, k, 1, k]);
        for (let a = 0; a < 4; a++) legs.push([x + Math.cos(a * 1.571 + 0.785) * k, 0.65, z + Math.sin(a * 1.571 + 0.785) * k, 0.06, 1.3, 0.06]);
        // cửa người chui hướng về lối đi
        dishes.push([x - s * 1.24 * k, 2.6, z + 0.1, 1, 1, 1, 0, 0, s * Math.PI / 2]);
        hubs.push([x - s * (1.24 * k + 0.2), 2.6, z + 0.1, 0.05, 0.22, 0.05, 0, 0, Math.PI / 2]);
        // ống đứng lên giàn trần
        pipes.push([x, 5.0, z, 0.075, 1.3, 0.075], [x + s * 0.5, 5.0, z + 0.4, 0.05, 1.7, 0.05]);
        joints.push([x, 4.75, z, 0.15, 0.09, 0.15], [x, 5.62, z, 0.13, 0.1, 0.13]);
        pipes.push([x, 0.5, z, 0.06, 0.6, 0.06]);
        if (i < 4) { panels.push([x - s * 0.1, 1.35, z - 2.75, 0.55, 1.5, 0.8]); screens.push([x - s * 0.385, 1.72, z - 2.75, 0.02, 0.36, 0.52]); }
      }
      many(tank, satin, tanks, hallIn); many(dish, steel, dishes, hallIn); many(cylG, steel, [...legs, ...hubs, ...joints], hallIn);
      for (const s of [-1, 1]) for (const [x, y, r] of [[4.55, 5.68, 0.1], [5.05, 5.85, 0.07], [4.05, 5.85, 0.06], [4.55, 0.24, 0.06]]) pipes.push([s * x, y, -21, r, 37, r, Math.PI / 2, 0, 0]);
      many(cylG, steel, pipes, hallIn);
      const hang = []; for (let i = 0; i < 8; i++) for (const s of [-1, 1]) hang.push([s * 4.55, 6.0, -4 - i * 5, 1.5, 0.06, 0.08], [s * 5.2, 6.4, -4 - i * 5, 0.05, 0.8, 0.05], [s * 3.9, 6.4, -4 - i * 5, 0.05, 0.8, 0.05]);
      many(box, dark, hang, hallIn); many(box, white, panels, hallIn); many(box, glow(0.35, 1.0, 2.2), screens, hallIn);
      // bệ đặt van
      many(cylG, white, [[0, 0.42, VALVE_Z, 1.75, 0.84, 1.75]], hallIn); many(cylG, navy, [[0, 0.87, VALVE_Z, 1.78, 0.06, 1.78]], hallIn);
      many(cylG, steel, [[0, 1.44, VALVE_Z, 0.07, 1.1, 0.07], [0, 0.92, VALVE_Z, 0.34, 0.04, 0.34], [0, 1.97, VALVE_Z, 0.2, 0.06, 0.2]], hallIn);
      many(keep(new THREE.TorusGeometry(1, 0.014, 8, 96)), glow(1.2, 2.2, 4), [[0, 0.8, VALVE_Z, 1.78, 1.78, 1.78, Math.PI / 2, 0, 0]], hallIn);
      hall.add(hallIn, mirrored(hallIn));
      const floorT = canvasTex(512, 512, (g, W, H) => { g.fillStyle = '#42557c'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(0, 0, W, 3); g.fillRect(0, 0, 3, H); });
      floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(5, 20);
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(HW * 2, HL)), std({ map: floorT, roughness: 0.28, transparent: true, opacity: 0.7, envMapIntensity: 0.7 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -HL / 2); hall.add(floor);
    }
    // quầng sáng cộng thêm (thay cho bloom)
    const haloT = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.42)'); r.addColorStop(0.6, 'rgba(255,255,255,.09)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    const halo = (parent, x, y, z, w, h, color, o) => { const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: haloT, color, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }))); s.position.set(x, y, z); s.scale.set(w, h, 1); s.renderOrder = 6; parent.add(s); return s; };
    halo(hall, 0, 3.1, VALVE_Z - 6, 12, 8, 0x8fb8ff, 0.4);
    const sunHalo = halo(outside, 0.1772 * 900, 0.0935 * 900 + 6, -0.9797 * 900, 560, 340, 0xff8f48, 0.26);

    /* ================= 4. van ================= */
    const valve = buildValve(ctx, hall, keep);
    valve.root.position.set(0, VALVE_Y, VALVE_Z);
    // miệng ống sáng lên: cửa vào lòng ống
    const portalM = keep(new THREE.ShaderMaterial({ transparent: true, uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv*2.-1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec2 u; uniform float k; void main(){ float r = length(u); vec3 c = mix(vec3(.75,1.25,1.7), vec3(.02,.09,.26), smoothstep(0.,.9,r)); gl_FragColor = vec4(mix(vec3(.004,.008,.02), c, k), 1.); ${OUT} }` }));
    const portal = new THREE.Mesh(keep(new THREE.CircleGeometry(0.108, 48)), portalM); portal.rotation.y = Math.PI / 2; portal.position.x = 1.128; valve.parts.stubR.add(portal);

    /* ================= 5. lòng ống nước ================= */
    const pipe = new THREE.Group(); scene.add(pipe);
    const curve = new THREE.CatmullRomCurve3([[0, 0, 4], [0, 0, -12], [2.2, 0.7, -26], [-1.8, 1.4, -42], [1.0, -0.4, -58], [0, 0, -74], [0, 0, -96]].map((a) => new THREE.Vector3(...a)));
    const tubeM = keep(new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: uT, end: { value: 0 } },
      vertexShader: 'varying vec2 u; varying float L; varying vec3 n; varying vec3 e; void main(){ u = uv; vec4 q = modelViewMatrix*vec4(position,1.); L = -q.z; e = q.xyz; n = normalMatrix*normal; gl_Position = projectionMatrix*q; }',
      fragmentShader: `varying vec2 u; varying float L; varying vec3 n; varying vec3 e; uniform float t, end; ${NOISE}
        void main(){ float a = u.y*6.28318; float z = u.x*92.;
          vec2 q = vec2(z*.5 - t*1.1, 0.); vec2 c = vec2(cos(a), sin(a));
          // vân sáng khúc xạ: hai lớp nhiễu trôi ngược nhau
          vec2 w = vec2(fbm(q*.8 + c*2.2), fbm(q*.8 + c.yx*2.2 + 5.));
          float n1 = vnoise(q*1.5 + c*4.2 + w*3.4), n2 = vnoise(q*2.1 + c.yx*5.1 + 11. + t*.35 + w*2.6);
          float ca = pow(1. - abs(n1 - n2), 7.)*.55*smoothstep(.25,.7,w.x);
          float n3 = vnoise(q*3.1 + c*8.), streak = pow(vnoise(c*5.5 + vec2(z*.10 - t*1.1, 3.)), 5.);
          float joint = smoothstep(.9988, .9996, abs(cos(z*3.14159/11.5)));
          vec3 N = normalize(n), V = normalize(-e); float fr = pow(1. - abs(dot(N,V)), 3.);
          vec3 col = mix(vec3(.006,.035,.12), vec3(.03,.17,.40), .5+.5*c.y);
          col += vec3(.22,.62,1.)*ca*(.42 + .5*max(c.y,0.)) + vec3(.6,.85,1.)*streak*.5*fr + vec3(.10,.3,.6)*n3*.12;
          col += vec3(.5,.75,1.)*joint*.35;
          float far = 1. - exp(-L*.036); col = mix(col, mix(vec3(.10,.42,.86), vec3(1.5,1.65,1.8), end), far*far);
          gl_FragColor = vec4(col,1.); ${OUT} }` }));
    pipe.add(new THREE.Mesh(keep(new THREE.TubeGeometry(curve, 260, 1.5, 48, false)), tubeM));
    const bubN = phone ? 90 : 190, bub = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 14, 10)), keep(new THREE.MeshPhysicalMaterial({ color: 0xbfe2ff, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.38, fog: false, envMapIntensity: 2.2 })), bubN);
    { const c = new THREE.Vector3(); for (let i = 0; i < bubN; i++) { curve.getPointAt(0.05 + rnd() * 0.93, c); const a = rnd() * 6.283, r = 0.55 + rnd() * 0.75, s = 0.012 + Math.pow(rnd(), 3) * 0.075; bub.setMatrixAt(i, M.compose(P3.set(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, c.z), Q.identity(), S3.set(s, s, s))); } bub.frustumCulled = false; pipe.add(bub); keep(bub); }
    const pipeEnd = halo(pipe, 0, 0, -90, 14, 14, 0xffffff, 0.9);

    /* ================= 6. dây chuyền lọ thuốc ================= */
    const line = new THREE.Group(); scene.add(line);
    const STEP = 0.6, LANES = [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8], ROWS = phone ? 48 : 62;
    const run = new THREE.Group();
    {
      const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
      const glassG = keep(new THREE.LatheGeometry(V([[0.001, 0.012], [0.17, 0.0], [0.2, 0.02], [0.205, 0.06], [0.205, 0.42], [0.19, 0.48], [0.12, 0.53], [0.105, 0.56], [0.105, 0.6]]), 22));
      const liqG = keep(new THREE.LatheGeometry(V([[0.001, 0.03], [0.17, 0.03], [0.185, 0.06], [0.185, 0.33], [0.001, 0.33]]), 18));
      const capG = keep(new THREE.LatheGeometry(V([[0.12, 0.585], [0.135, 0.59], [0.135, 0.68], [0.125, 0.695], [0.001, 0.695]]), 22));
      const topG = keep(new THREE.LatheGeometry(V([[0.128, 0.695], [0.128, 0.725], [0.118, 0.735], [0.001, 0.735]]), 22));
      const vials = []; for (let r = 0; r < ROWS; r++) for (const x of LANES) vials.push([x, 0, 6 - r * STEP, 1, 1, 1]);
      const set = new THREE.Group();
      many(liqG, std({ color: 0x2f7fe0, roughness: 0.08, metalness: 0.0, emissive: 0x0b3f9c, emissiveIntensity: 0.5 }), vials, set);
      many(capG, steel, vials, set); many(topG, std({ color: 0x2456d6, roughness: 0.3, emissive: 0x0a2a8a, emissiveIntensity: 0.4 }), vials, set);
// thuỷ tinh: trong ở giữa, sáng dần ở mép (rẻ hơn nhiều so với khúc xạ thật)
      const vialM = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { fogC: { value: scene.fog.color } },
        vertexShader: 'varying vec3 n, e; void main(){ vec4 q = modelViewMatrix * instanceMatrix * vec4(position,1.); e = -q.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * q; }',
        fragmentShader: `varying vec3 n, e; uniform vec3 fogC; void main(){ vec3 N = normalize(n), V = normalize(e); float f = pow(1. - abs(dot(N,V)), 2.2);
          float s = smoothstep(.10,.0,abs(N.x + .52)) + .6*smoothstep(.06,.0,abs(N.x - .62)); s *= smoothstep(.5,.2,abs(N.y));
          float L = smoothstep(5., 30., length(e)); vec3 c = mix(vec3(.50,.72,1.), vec3(1.5), s*.7);
          gl_FragColor = vec4(mix(c, fogC, L), (.05 + .8*f + s*.5) * (1. - L*.7)); ${OUT} }` }));
      const gl = many(glassG, vialM, vials, set); gl.renderOrder = 3;
      run.add(set); line.add(run);
      const refl = mirrored(set); refl.traverse((o) => { if (o.material === vialM) o.visible = false; }); run.add(refl);
      const LEN = ROWS * STEP, mid = 6 - LEN / 2;
      const belt = new THREE.Mesh(keep(new THREE.PlaneGeometry(4.5, LEN)), std({ color: 0x1b2942, roughness: 0.25, metalness: 0.4, transparent: true, opacity: 0.74 })); belt.rotation.x = -Math.PI / 2; belt.position.set(0, 0, mid); belt.renderOrder = 1; line.add(belt);
      const rails = []; for (const x of [-2.1, -1.5, -0.9, -0.3, 0.3, 0.9, 1.5, 2.1]) rails.push([x, 0.13, mid, 0.022, LEN, 0.022, Math.PI / 2, 0, 0]);
      for (const x of [-2.32, 2.32]) rails.push([x, 0.05, mid, 0.11, LEN, 0.11, Math.PI / 2, 0, 0]);
      many(cylG, steel, rails, line);
      // cổng kiểm tra: khung inox, dải sáng
      const fr = [], lt = [];
      for (let i = 0; i < 6; i++) { const z = -3.4 - i * 6.2; fr.push([-2.75, 1.4, z, 0.45, 3.6, 0.9], [2.75, 1.4, z, 0.45, 3.6, 0.9], [0, 3.35, z, 5.95, 0.5, 0.9]); lt.push([-2.5, 1.4, z, 0.04, 3.2, 0.14], [2.5, 1.4, z, 0.04, 3.2, 0.14], [0, 3.08, z, 5.0, 0.04, 0.14]); }
      many(box, std({ color: 0xb9c5d8, metalness: 0.85, roughness: 0.38 }), fr, line); many(box, glow(1.5, 2.6, 4.6), lt, line);
      const fl = new THREE.Mesh(keep(new THREE.PlaneGeometry(60, 90)), std({ color: 0x0c1730, roughness: 0.5 })); fl.rotation.x = -Math.PI / 2; fl.position.set(0, -1.2, -25); line.add(fl);
      const ll = []; for (let i = 0; i < 12; i++) for (const x of [-9, -5, 5, 9]) ll.push([x, 5.2, 2 - i * 5, 0.3, 0.05, 3.4]);
      many(box, lamp, ll, line);
      halo(line, 0, 1.6, -36, 26, 12, 0x6ea6ff, 0.75);
    }

    /* ================= màn phủ khi chuyển không gian ================= */
    const veil = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { c: { value: new THREE.Color() }, a: { value: 0 } },
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform vec3 c; uniform float a; void main(){ gl_FragColor = vec4(c, a); }' })));
    veil.frustumCulled = false; veil.renderOrder = 99; scene.add(veil);
    const BLUE = new THREE.Color(0.10, 0.42, 0.86).convertLinearToSRGB(), WHITE = new THREE.Color(0.93, 0.96, 1);

    /* ================= kéo để xoay van ================= */
    const host = ctx.el; let yaw = 0, vYaw = 0, tilt = 0, pid = null, lx = 0, ly = 0, back = false, canDrag = false;
    host.style.touchAction = 'pan-y';
    const down = (e) => { if (!canDrag || e.button !== 0) return; pid = e.pointerId; lx = e.clientX; ly = e.clientY; vYaw = 0; back = false; host.setPointerCapture?.(pid); host.classList.add('is-dragging'); };
    const move = (e) => { if (e.pointerId !== pid) return; const d = (e.clientX - lx) * 0.009; yaw += d; vYaw = d * 60; if (e.pointerType !== 'touch') tilt = clamp(tilt + (e.clientY - ly) * 0.004, -0.4, 0.4); lx = e.clientX; ly = e.clientY; };
    const up = (e) => { if (e.pointerId !== pid) return; pid = null; host.classList.remove('is-dragging'); };
    const reset = () => { back = true; vYaw = 0; };
    const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['dblclick', reset]];
    on.forEach(([n, f]) => host.addEventListener(n, f));

    // biên dịch shader của mọi cảnh trước, để không khựng khi chuyển cảnh
    camera.position.set(0, 60, 250); camera.updateMatrixWorld();
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera);
    // nạp sẵn hình khối và texture lên GPU: vẽ mọi cảnh một lần vào một ô nhỏ
    {
      const rt = new THREE.WebGLRenderTarget(16, 16), culled = [];
      scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
      renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
      culled.forEach((o) => { o.frustumCulled = true; }); rt.dispose();
    }

    const k = new Array(7), look = new THREE.Vector3();
    let mx = 0, my = 0, tx = 0, ty = 0;
    const mouse = (e) => { if (e.pointerType !== 'touch') { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; } };
    addEventListener('pointermove', mouse, { passive: true });
    const setFog = (r, g, b, n, f) => { scene.fog.color.setRGB(r, g, b); scene.fog.near = n; scene.fog.far = f; };

    return {
      frame(t, dt, still) {
        const p = ctx.p; uT.value = t;
        const inPipe = p >= CUT_PIPE && p < CUT_LINE, inLine = p >= CUT_LINE, inPlant = p < CUT_PIPE;
        const deep = inPlant && p > 0.36;
        pipe.visible = inPipe; line.visible = inLine; hall.visible = inPlant && p > 0.13;
        outside.visible = inPlant && !deep;
        clouds.visible = p < 0.3; clouds.material.uniforms.gone.value = smooth(0.24, 0.3, p);
        sunL.visible = true; sunL.intensity = inLine ? 0 : deep ? 0.35 : 2.2;

        const wide = camera.aspect; let roll = 0;
        if (inPipe) {
          const u = 0.03 + smooth(CUT_PIPE - 0.03, CUT_LINE + 0.05, p) * 0.86;
          curve.getPointAt(Math.min(u, 0.97), camera.position); curve.getPointAt(Math.min(u + 0.06, 0.995), look);
          k[6] = 62; roll = Math.sin(p * 40) * 0.07;
          tubeM.uniforms.end.value = smooth(0.765, 0.815, p); pipeEnd.material.opacity = smooth(0.75, 0.81, p);
        } else {
          along(inLine ? PATH_LINE : PATH_PLANT, p, k);
          camera.position.set(k[0], k[1], k[2]); look.set(k[3], k[4], k[5]);
        }
        // màn hình dọc: lùi ra / đưa van vào giữa, chừa phần dưới cho chữ
        const tall = clamp((1.15 - wide) / 0.7);
        const at = smooth(0.45, 0.52, p) * (1 - smooth(0.615, 0.66, p));
        if (tall && inPlant) { camera.position.z += at * tall * 3.6; camera.position.x *= 1 - at * tall; look.x *= 1 - at * tall; }
        // chuột lệch nhẹ góc nhìn
        const ease = 1 - Math.exp(-dt * 3); mx += (tx - mx) * ease; my += (ty - my) * ease;
        const free = inPipe ? 0.15 : 1 - smooth(0.62, 0.69, p) * (inPlant ? 1 : 0);
        camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(look);
        if (!still) { camera.rotateY(-mx * 0.05 * free); camera.rotateX(-my * 0.03 * free); }
        camera.fov = k[6] + tall * (inPlant ? 12 : 8) * (inPipe ? 0 : 1);
        camera.near = inPlant ? (p < 0.27 ? 1 : 0.03) : 0.05; camera.far = outside.visible ? 2400 : 140;
        // khi xem van trên màn hình rộng, đẩy van sang phải
        const sx = at * (1 - tall) * 0.13, sy = at * tall * 0.13;
        if (at > 0.001) camera.setViewOffset(ctx.w, ctx.h, -sx * ctx.w, sy * ctx.h, ctx.w, ctx.h); else if (camera.view) camera.clearViewOffset();
        camera.updateProjectionMatrix(); camera.updateMatrixWorld();

        if (inPlant) {
          deep ? setFog(0.36, 0.45, 0.62, 14, 90) : setFog(0.50, 0.40, 0.42, 120, 900);
          // kính tan đi khi camera chạm mặt kính
          glass.material.opacity = 0.14 + 0.35 * Math.exp(-Math.pow(camera.position.z / 2.4, 2));
          const ex = kit.ease.inOut(smooth(0.465, 0.535, p)) * (1 - kit.ease.inOut(smooth(0.595, 0.645, p)));
          valve.explode(ex);
          canDrag = p > 0.45 && p < 0.61; host.classList.toggle('can-drag', canDrag); if (!canDrag && pid !== null) up({ pointerId: pid });
          if (pid === null && !still) { if (back || !canDrag) { const q = 1 - Math.exp(-dt * 6), r = Math.round(yaw / 6.28318) * 6.28318; yaw += (r - yaw) * q; tilt -= tilt * q; if (Math.abs(r - yaw) < 0.002) back = false; } else { yaw += vYaw * dt; vYaw *= Math.exp(-dt * 2.6); } }
          const lock = smooth(0.60, 0.65, p);
          valve.root.rotation.y = lerp(-0.55 + (p - 0.5) * 3.4 + 0.05 * Math.sin(t * 0.4) + yaw, -Math.PI / 2 + Math.round(yaw / 6.28318) * 6.28318, lock);
          valve.root.rotation.x = tilt * (1 - lock);
          portalM.uniforms.k.value = smooth(0.62, 0.68, p);
        } else { canDrag = false; host.classList.remove('can-drag'); }
        if (inPipe) setFog(0.1, 0.42, 0.86, 10, 80);
        if (inLine) { setFog(0.03, 0.08, 0.2, 5, 30); run.position.z = still ? 0 : (t * 0.42) % STEP; }

        const v = veil.material.uniforms;
        const a1 = Math.max(0, 1 - Math.abs(p - CUT_PIPE) / 0.012), a2 = p < CUT_LINE ? smooth(CUT_LINE - 0.022, CUT_LINE - 0.002, p) : 1 - smooth(CUT_LINE, CUT_LINE + 0.028, p);
        v.a.value = Math.max(a1, a2); v.c.value.copy(a1 > a2 ? BLUE : WHITE); veil.visible = v.a.value > 0.002;
      },
      destroy() {
        on.forEach(([n, f]) => host.removeEventListener(n, f)); removeEventListener('pointermove', mouse);
        for (const d of trash) { d?.userData?.dispose?.(); d?.dispose?.(); }
      },
    };
  },
};
