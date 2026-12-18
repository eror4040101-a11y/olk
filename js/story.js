// =====================================================================
//  Преміум-головна: «сайт-історія», що розгортається при прокрутці.
//  1) ключ опускається на тросі й повертається, двері розходяться;
//  2) «прогулянка» квартирою: фото змінюються, лічильник рахує м², кімнати…;
//  3) біжучий рядок, великий заголовок, лічильники, заклик до бронювання.
//  Вмикається в js/config.js: STORY: true
// =====================================================================

import { esc, fmtNum, fmtPrice, plural, safeUrl, telHref, ICONS } from './utils.js?v=14';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const ease = (t) => 1 - Math.pow(1 - t, 3);

const KEY_SVG = `
<svg viewBox="0 0 64 160" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <circle cx="32" cy="30" r="22"/><circle cx="32" cy="30" r="8"/>
  <path d="M32 52v96"/><path d="M32 118h16"/><path d="M32 134h12"/><path d="M32 148h18"/>
</svg>`;

let handler = null;
let observer = null;

/** Квартира для «прогулянки»: та, в якій найбільше фото. */
function featured(list) {
  return [...list].filter((a) => a.photos.length).sort((a, b) => b.photos.length - a.photos.length)[0] || null;
}

function walkSteps(a) {
  const steps = [];
  if (a.area) steps.push({ num: +a.area, unit: 'м²', text: 'Простору тільки для вас.' });
  steps.push(a.rooms === 0
    ? { num: 1, unit: 'студія', text: 'Усе під рукою, нічого зайвого.' }
    : { num: a.rooms, unit: plural(a.rooms, ['кімната', 'кімнати', 'кімнат']), text: 'Окремі зони для сну й відпочинку.' });
  steps.push({ num: a.guests, unit: plural(a.guests, ['гість', 'гості', 'гостей']), text: 'Комфортно для всієї компанії.' });
  if (a.amenities.length) steps.push({ num: a.amenities.length, unit: 'зручностей', text: a.amenities.slice(0, 3).join(' · ') + '.' });
  steps.push({ num: a.price, unit: 'грн / доба', text: 'Чесна ціна. Без передоплати.' });
  return steps;
}

export function storyHtml(state) {
  const s = state.settings;
  const list = state.apartments;
  const f = featured(list);
  if (!f) return '';
  const photos = f.photos.map(safeUrl).filter(Boolean);
  const steps = walkSteps(f).slice(0, Math.max(1, Math.min(photos.length, 5)));
  const shots = photos.slice(0, steps.length);
  const city = s.city ? ` · ${esc(s.city.toUpperCase())}` : '';
  const minPrice = Math.min(...list.map((a) => a.price).filter(Boolean));
  const allAmen = [...new Set(list.flatMap((a) => a.amenities))];
  const marquee = [s.city, ...new Set(list.map((a) => a.district).filter(Boolean)), ...allAmen.slice(0, 5), 'Без передоплати']
    .filter(Boolean).map((t) => esc(String(t).toUpperCase()));
  const marqueeRow = marquee.map((t) => `<span>${t}</span><i>✦</i>`).join('');
  const statement = (s.tagline || 'Затишні квартири подобово').replace(/\.$/, '');
  const second = photos[Math.min(1, photos.length - 1)];

  return `
  <div class="story" id="story">
    <section class="st-intro" id="st-intro">
      <div class="st-pin">
        <img class="st-photo" id="st-photo" src="${esc(photos[0])}" alt="">
        <div class="st-door left" id="st-door-l"></div>
        <div class="st-door right" id="st-door-r"></div>
        <div class="st-logo" id="st-logo">
          <div class="st-rope" id="st-rope"><span class="st-line"></span><div class="st-key" id="st-key">${KEY_SVG}</div></div>
          <h1 class="st-name">${esc(s.site_name)}<b>.</b></h1>
          <p class="st-sub">ПОДОБОВА ОРЕНДА${city}</p>
        </div>
        <div class="st-hint" id="st-hint"><span></span>Гортайте</div>
        <div class="st-more" id="st-more"><span class="st-more-ic"><i></i></span><b>Продовжуйте гортати</b></div>
      </div>
    </section>

    <section class="st-walk" id="st-walk" style="--n:${shots.length}">
      <div class="st-pin">
        ${shots.map((p, i) => `<img class="st-shot" data-i="${i}" src="${esc(p)}" alt="" ${i > 1 ? 'loading="lazy"' : ''}>`).join('')}
        <div class="st-shade"></div>
        <div class="st-cap">
          <p class="st-eyebrow">Зайдіть всередину · ${esc(f.title)}</p>
          <div class="st-counter"><b id="st-num">0</b><span id="st-unit"></span></div>
          <p class="st-cap-text" id="st-text"></p>
        </div>
        <div class="st-steps">${shots.map((_, i) => `<span data-i="${i}"></span>`).join('')}</div>
        <a class="st-open" href="#/a/${esc(f.id)}">Відкрити квартиру ${ICONS.next}</a>
      </div>
    </section>

    <div class="st-marquee" aria-hidden="true"><div class="st-track">${marqueeRow}${marqueeRow}${marqueeRow}</div></div>

    <section class="st-statement">
      <div class="st-stripe"></div>
      <h2 class="st-big">${esc(statement.toUpperCase())}<b>.</b></h2>
      <div class="st-cut" id="st-cut"><img src="${esc(second)}" alt="" loading="lazy"></div>
    </section>

    <section class="st-stats" id="st-stats">
      <div><b data-count="${list.length}">0</b><span>${plural(list.length, ['квартира', 'квартири', 'квартир'])}</span></div>
      <div><b data-count="${minPrice}">0</b><span>грн / доба — від</span></div>
      <div><b data-count="${list.reduce((n, a) => n + a.photos.length, 0)}">0</b><span>справжніх фото</span></div>
      <div><b data-count="${allAmen.length}">0</b><span>зручностей</span></div>
    </section>

    <section class="st-cta">
      <h2>ГОТОВІ ЗАСЕЛИТИСЯ<b>?</b></h2>
      <div class="st-cta-btns">
        <a class="btn primary" href="#catalog" data-go-catalog>Обрати квартиру</a>
        ${s.phone ? `<a class="btn" href="${telHref(s.phone)}">${ICONS.phone}<span>${esc(s.phone)}</span></a>` : ''}
      </div>
      <p class="st-note">від ${fmtPrice(minPrice)} / доба · без передоплати</p>
    </section>
  </div>`;
}

export function unbindStory() {
  if (handler) {
    window.removeEventListener('scroll', handler);
    window.removeEventListener('resize', handler);
    handler = null;
  }
  observer?.disconnect();
  observer = null;
}

export function bindStory(state) {
  unbindStory();
  const root = document.getElementById('story');
  if (!root) return;
  const f = featured(state.apartments);
  const steps = walkSteps(f).slice(0, root.querySelectorAll('.st-shot').length);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) root.classList.add('st-static');

  const intro = root.querySelector('#st-intro');
  const walk = root.querySelector('#st-walk');
  const el = (id) => root.querySelector('#' + id);
  const key = el('st-key'), rope = el('st-rope'), logo = el('st-logo');
  const doorL = el('st-door-l'), doorR = el('st-door-r'), photo = el('st-photo');
  const hint = el('st-hint'), more = el('st-more');
  const shots = [...root.querySelectorAll('.st-shot')];
  const dots = [...root.querySelectorAll('.st-steps span')];
  const num = el('st-num'), unit = el('st-unit'), text = el('st-text');
  const cut = el('st-cut');
  let lastStep = -1;

  const progress = (section) => {
    const r = section.getBoundingClientRect();
    const total = r.height - innerHeight;
    return total > 0 ? clamp(-r.top / total) : 0;
  };

  // Плавність: показуємо не точну позицію прокрутки, а «доганяємо» її.
  // Колесо мишки стрибає по 100px — без цього фото перемикались би ривками.
  const smooth = { intro: 0, walk: 0 };
  const smoothstep = (t) => t * t * (3 - 2 * t);

  const draw = () => {
    // --- 1. ключ і двері
    const p = reduced ? 1 : smooth.intro;
    const drop = ease(seg(p, 0, 0.32));
    const turn = ease(seg(p, 0.32, 0.46));
    const open = ease(seg(p, 0.5, 0.86));
    rope.style.transform = `translate3d(0, ${(drop - 1) * 70}vh, 0)`;
    key.style.transform = `perspective(400px) rotateY(${turn * 160}deg) scale(${1 + turn * 0.15})`;
    doorL.style.transform = `translate3d(${-open * 101}%, 0, 0)`;
    doorR.style.transform = `translate3d(${open * 101}%, 0, 0)`;
    logo.style.opacity = 1 - seg(p, 0.48, 0.66);
    logo.style.transform = `scale(${1 + seg(p, 0.48, 0.8) * 0.35})`;
    photo.style.transform = `scale(${1.3 - open * 0.22})`;
    hint.style.opacity = 1 - seg(p, 0, 0.08);
    // підказка вискакує, коли двері вже відчинились, і ховається, щойно почалась прогулянка
    more.classList.toggle('show', p > 0.84 && smooth.walk < 0.02);

    // --- 2. прогулянка: кожне наступне фото плавно проявляється й «наближається»,
    //        попереднє тим часом повільно відпливає вперед і темніє
    const n = shots.length;
    if (n) {
      const local = smooth.walk * n;
      shots.forEach((s, i) => {
        const inT = i === 0 ? 1 : smoothstep(clamp((local - i + 0.55) / 0.65)); // проявлення
        const outT = i === n - 1 ? 0 : smoothstep(clamp((local - i - 0.45) / 0.65)); // відхід
        const life = clamp((local - i + 0.55) / 1.55); // повільний наїзд камери весь час, поки фото на екрані
        s.style.opacity = inT;
        s.style.transform = `scale(${(1.16 - 0.1 * life + 0.06 * outT).toFixed(4)})`;
        s.style.filter = outT > 0.01 ? `brightness(${(1 - 0.35 * outT).toFixed(3)})` : '';
      });
      const step = Math.min(n - 1, Math.max(0, Math.round(local - 0.25)));
      const st = steps[step];
      const k = ease(clamp((local - step + 0.25) / 0.5));
      num.textContent = fmtNum(Math.round(st.num * (step === 0 && local <= 0 ? 0 : k)));
      if (step !== lastStep) {
        lastStep = step;
        unit.textContent = st.unit;
        text.textContent = st.text;
        text.classList.remove('in'); void text.offsetWidth; text.classList.add('in');
        dots.forEach((d, i) => d.classList.toggle('on', i <= step));
      }
    }

    // --- 3. паралакс вирізаного фото
    if (cut) {
      const r = cut.getBoundingClientRect();
      const t = clamp(1 - (r.top + r.height) / (innerHeight + r.height));
      cut.style.transform = `translate3d(0, ${(0.5 - t) * 80}px, 0)`;
    }
  };

  let running = false;
  const loop = () => {
    if (!document.getElementById('story')) { running = false; return; }
    const ti = progress(intro), tw = progress(walk);
    // 0.09 — наскільки швидко «доганяємо» прокрутку: менше = плавніше, але з більшою затримкою
    smooth.intro += (ti - smooth.intro) * 0.09;
    smooth.walk += (tw - smooth.walk) * 0.09;
    draw();
    if (Math.abs(ti - smooth.intro) > 0.0004 || Math.abs(tw - smooth.walk) > 0.0004) requestAnimationFrame(loop);
    else { smooth.intro = ti; smooth.walk = tw; draw(); running = false; }
  };
  handler = () => {
    if (running) return;
    running = true;
    requestAnimationFrame(loop);
  };
  window.addEventListener('scroll', handler, { passive: true });
  window.addEventListener('resize', handler);
  smooth.intro = progress(intro);
  smooth.walk = progress(walk);
  draw();

  // --- 4. лічильники, коли блок з'являється на екрані
  observer = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      observer.unobserve(e.target);
      e.target.querySelectorAll('[data-count]').forEach((b) => {
        const to = +b.dataset.count, t0 = performance.now(), dur = reduced ? 0 : 1400;
        const tick = (t) => {
          const k = dur ? ease(clamp((t - t0) / dur)) : 1;
          b.textContent = fmtNum(Math.round(to * k));
          if (k < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    });
  }, { threshold: 0.35 });
  const stats = root.querySelector('#st-stats');
  if (stats) observer.observe(stats);

  root.querySelectorAll('[data-go-catalog]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
}
