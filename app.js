(() => {
  const D = window.REPASSA;
  const $ = (s, r = document) => r.querySelector(s);
  const img = (id, ext = 'webp') => `img/${id}.${ext}`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- ngôn ngữ: bản gốc là tiếng Việt, i18n.js giữ bản tiếng Anh ---------- */
  const root = document.documentElement;
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* trình duyệt chặn lưu trữ */ } };
  const T = s => (root.lang === 'en' && window.REPASSA_EN[s]) || s;
  const original = new WeakMap();
  const ATTRS = ['aria-label', 'alt', 'title', 'placeholder', 'content'];
  // dịch mọi chữ và thuộc tính trong một phần tử, luôn tính từ câu gốc
  function translate(el) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      if (/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) continue;
      if (!original.has(n)) original.set(n, n.data);
      const src = original.get(n), key = src.trim();
      if (key) n.data = src.replace(key, () => T(key));
    }
    [el, ...el.querySelectorAll(ATTRS.map(a => `[${a}]`).join())].forEach(x => {
      if (x.id === 'themeBtn') return;
      if (!original.has(x)) original.set(x, Object.fromEntries(ATTRS.filter(a => x.hasAttribute(a)).map(a => [a, x.getAttribute(a)])));
      Object.entries(original.get(x)).forEach(([a, v]) => x.setAttribute(a, T(v)));
    });
  }
  function setLang(lang) {
    root.lang = lang;
    translate(root);
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
    labelTheme();
  }
  $('.lang').addEventListener('click', e => {
    const b = e.target.closest('[data-lang]');
    if (b) { save('repassa-ngon-ngu', b.dataset.lang); setLang(b.dataset.lang); }
  });

  /* ---------- sáng / tối ---------- */
  const themeBtn = $('#themeBtn');
  function labelTheme() {
    const t = T(root.dataset.theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối');
    themeBtn.setAttribute('aria-label', t); themeBtn.title = t;
  }
  themeBtn.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    save('repassa-theme', root.dataset.theme); labelTheme();
  });

  /* ---------- menu ---------- */
  const menuBtn = $('.menu-btn'), nav = $('#nav');
  menuBtn.addEventListener('click', () => {
    const open = menuBtn.getAttribute('aria-expanded') !== 'true';
    menuBtn.setAttribute('aria-expanded', open);
    nav.classList.toggle('open', open);
  });
  nav.addEventListener('click', e => {
    if (e.target.tagName === 'A') { menuBtn.setAttribute('aria-expanded', 'false'); nav.classList.remove('open'); }
  });
  const top = $('.top');
  const track = $('[data-three-track]');
  const onScroll = () => top.classList.toggle('solid', track.getBoundingClientRect().bottom < 70);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---------- stats ---------- */
  const counts = { partners: D.partners.length, customers: D.customers.length, projects: D.projects.length };
  document.querySelectorAll('[data-count]').forEach(el => { el.textContent = counts[el.dataset.count]; });

  /* ---------- scope ring ---------- */
  const ring = $('#ring'), tabs = $('#ringTabs'), detail = $('#scopeDetail'), vp = $('#ringViewport');
  const N = D.scope.length, step = 360 / N;
  let idx = 0, angle = 0;
  D.scope.forEach((s, i) => {
    const card = document.createElement('button');
    card.className = 'ring-card';
    card.style.setProperty('--a', `${i * step}deg`);
    card.setAttribute('aria-label', s.name);
    card.tabIndex = -1;
    card.innerHTML = `<img src="${img(s.img)}" alt=""><span>${esc(s.name)}</span>`;
    card.addEventListener('click', () => go(i));
    ring.appendChild(card);
    const t = document.createElement('button');
    t.className = 'tab'; t.role = 'tab'; t.textContent = s.name;
    t.addEventListener('click', () => go(i));
    tabs.appendChild(t);
  });
  function radius() { return Math.min(520, Math.max(170, vp.clientWidth * 0.33)); }
  function layout() { ring.style.setProperty('--r', radius() + 'px'); }
  function go(i, dir) {
    const target = ((i % N) + N) % N;
    let delta = target - idx;
    if (dir) delta = dir; else { if (delta > N / 2) delta -= N; if (delta < -N / 2) delta += N; }
    idx = target; angle -= delta * step;
    ring.style.setProperty('--ring', `${angle}deg`);
    [...ring.children].forEach((c, k) => {
      const d = Math.min((k - idx + N) % N, (idx - k + N) % N);
      c.classList.toggle('on', d === 0); c.classList.toggle('near', d === 1);
    });
    [...tabs.children].forEach((t, k) => { t.setAttribute('aria-selected', k === idx); t.tabIndex = k === idx ? 0 : -1; });
    const s = D.scope[idx];
    detail.innerHTML = `
      <div class="sd-text"><h3>${esc(s.name)}</h3><p>${esc(s.line)}</p>
        <ul>${s.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div class="sd-pics">${[s.img, ...s.extra].map((p, k) => `<img src="${img(p)}" alt="${k ? '' : esc(s.alt)}" loading="lazy">`).join('')}</div>`;
    translate(detail);
  }
  $('#ringPrev').addEventListener('click', () => go(idx - 1, -1));
  $('#ringNext').addEventListener('click', () => go(idx + 1, 1));
  tabs.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { go(idx + 1, 1); tabs.children[idx].focus(); }
    if (e.key === 'ArrowLeft') { go(idx - 1, -1); tabs.children[idx].focus(); }
  });
  // drag / swipe
  let sx = null;
  vp.addEventListener('pointerdown', e => { sx = e.clientX; });
  addEventListener('pointerup', e => {
    if (sx === null) return; const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 40) go(idx + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  });
  layout(); go(0); addEventListener('resize', layout);

  /* ---------- partners ---------- */
  const pg = $('#partnerGrid');
  pg.innerHTML = D.partners.map(p => `
    <li class="partner tilt"><div class="logo-box"><img src="${img(p.logo, p.ext)}" alt="${esc(p.name)}" loading="lazy"></div>
    <p>${esc(p.what)}</p></li>`).join('');

  /* ---------- customers ---------- */
  $('#logoWall').innerHTML = D.customers.map(([id, n]) => `<li class="tilt"><img src="${img(id)}" alt="${esc(n)}" loading="lazy"></li>`).join('');

  /* ---------- projects ---------- */
  const grid = $('#projectGrid'), filters = $('#filters');
  const cats = { all: 'Tất cả', ...D.cats };
  let cur = 'all';
  filters.innerHTML = Object.entries(cats).map(([k, v]) => {
    const n = k === 'all' ? D.projects.length : D.projects.filter(p => p.cat === k).length;
    return `<button data-cat="${k}" aria-pressed="${k === 'all'}">${esc(v)} <small>${n}</small></button>`;
  }).join('');
  const logoImgs = ids => ids.map(id => `<img src="${img(id)}" alt="${esc(D.logos[id] || '')}" title="${esc(D.logos[id] || '')}">`).join('');
  grid.innerHTML = D.projects.map((p, i) => `
    <li class="project tilt" data-cat="${p.cat}">
      <button class="project-btn" data-i="${i}" aria-haspopup="dialog">
        <span class="p-img"><img src="${img(p.img)}" alt="" loading="lazy"></span>
        <span class="p-body">
          <span class="p-cat">${esc(D.cats[p.cat])}</span>
          <span class="p-title">${esc(p.t)}</span>
          ${p.model ? `<span class="p-model">Model ${esc(p.model)}</span>` : ''}
          <span class="p-spec">${esc(p.specs[0])}</span>
          <span class="p-logos"><span class="lbl">Khách hàng</span>${logoImgs(p.cus)}</span>
        </span>
      </button>
    </li>`).join('');
  function filter(cat) {
    cur = cat;
    filters.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === cat));
    grid.querySelectorAll('.project').forEach(li => {
      const show = cat === 'all' || li.dataset.cat === cat;
      li.hidden = !show;
    });
    // thẻ cuối đứng một mình trong hàng (lưới 3 hoặc 2 cột) thì trải ngang cho đủ hàng
    const shown = [...grid.children].filter(li => !li.hidden);
    [...grid.children].forEach(li => li.classList.remove('alone3', 'alone2'));
    const last = shown[shown.length - 1];
    if (last) { last.classList.toggle('alone3', shown.length % 3 === 1); last.classList.toggle('alone2', shown.length % 2 === 1); }
  }
  filters.addEventListener('click', e => { const b = e.target.closest('button'); if (b) filter(b.dataset.cat); });
  document.querySelectorAll('[data-filter-go]').forEach(a => a.addEventListener('click', () => filter(a.dataset.filterGo)));

  filter('all');

  /* ---------- dialog ---------- */
  const dlg = $('#dlg'), body = $('#dlgBody');
  let lastFocus = null;
  function openDlg(html) {
    lastFocus = document.activeElement;
    body.innerHTML = html; translate(body); dlg.showModal();
    const v = body.querySelector('video'); if (v && !reduce) v.play().catch(() => {});
  }
  dlg.addEventListener('close', () => { body.innerHTML = ''; lastFocus && lastFocus.focus(); });
  $('#dlgClose').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  grid.addEventListener('click', e => {
    const b = e.target.closest('.project-btn'); if (!b) return;
    const p = D.projects[+b.dataset.i];
    const pics = [p.img, ...(p.more || [])];
    openDlg(`
      <div class="d-media">
        ${p.video ? `<video src="${p.video}" poster="${img(p.img)}" muted loop playsinline controls></video>` : `<img class="d-main" src="${img(p.img)}" alt="${esc(p.t)}">`}
        ${pics.length > 1 || p.video ? `<div class="d-thumbs">${pics.map(x => `<button data-src="${img(x)}"><img src="${img(x)}" alt=""></button>`).join('')}</div>` : ''}
      </div>
      <div class="d-text">
        <p class="p-cat">${esc(D.cats[p.cat])}</p>
        <h3 id="dlgTitle">${esc(p.t)}</h3>
        ${p.model ? `<p class="p-model">Model ${esc(p.model)}</p>` : ''}
        <ul>${p.specs.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        <div class="d-logos"><div><span class="lbl">Khách hàng</span>${logoImgs(p.cus)}</div>
        <div><span class="lbl">Nhà sản xuất</span>${logoImgs(p.sup)}</div></div>
      </div>`);
  });
  body.addEventListener('click', e => {
    const t = e.target.closest('[data-src]'); if (!t) return;
    const media = body.querySelector('.d-media');
    const old = media.querySelector('.d-main, video');
    const im = document.createElement('img'); im.className = 'd-main'; im.src = t.dataset.src; im.alt = '';
    old.replaceWith(im);
  });

  /* ---------- contact ---------- */
  const EMAIL = 'adminsalesvn@REPASSA.com';
  $('#contactTopic').innerHTML = [...D.scope.map(s => s.name), 'Lắp đặt và bảo trì', 'Khác'].map(n => `<option>${esc(n)}</option>`).join('');
  $('.copy').addEventListener('click', async e => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = T('Đã sao chép'); }
    catch { b.textContent = T('Không sao chép được'); }
    setTimeout(() => { b.textContent = 'Sao chép'; translate(b); }, 2000);
  });
  $('#contactForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const subject = `${T('Yêu cầu tư vấn')}: ${f.topic}${f.company ? ' - ' + f.company : ''}`;
    const text = [`${T('Họ tên')}: ${f.name}`, `${T('Công ty')}: ${f.company || T('(chưa ghi)')}`, `${T('Quan tâm đến')}: ${f.topic}`, '', f.msg].join('\r\n');
    location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    $('#formNote').textContent = `${T('Đang mở ứng dụng email. Nếu không thấy, hãy gửi trực tiếp tới')} ${EMAIL}.`;
  });

  setLang(root.lang); // sau khi mọi danh sách đã dựng xong

  /* ---------- 3D tilt ---------- */
  if (!reduce && matchMedia('(hover: hover)').matches) {
    document.addEventListener('pointermove', e => {
      const el = e.target.closest && e.target.closest('.tilt');
      document.querySelectorAll('.tilt.tilting').forEach(t => { if (t !== el) { t.classList.remove('tilting'); t.style.removeProperty('--rx'); t.style.removeProperty('--ry'); } });
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.classList.add('tilting');
      el.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
    }, { passive: true });
  }

  /* ---------- reveal ---------- */
  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('section:not(.flight) h2, .stats > div, .partner, .project, .steps li, .logo-wall li, .feature-media').forEach((el, i) => {
    el.classList.add('rv'); el.style.setProperty('--d', `${(i % 6) * 50}ms`); io.observe(el);
  });

  /* feature video: play when visible */
  const fv = document.querySelector('.feature video');
  if (fv && !reduce) new IntersectionObserver(([en]) => { en.isIntersecting ? fv.play().catch(() => {}) : fv.pause(); }, { threshold: .4 }).observe(fv);
})();
