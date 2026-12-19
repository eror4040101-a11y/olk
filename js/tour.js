// =====================================================================
//  «Тур» квартирою на початку її сторінки: фото на весь екран змінюють
//  одне одне під час прокрутки, на кожному свій підпис (м², кімнати…).
//  Після туру йде звичайне оголошення. Потрібно щонайменше 2 фото.
// =====================================================================

import { esc, fmtNum, fmtPrice, plural, safeUrl, ICONS } from './utils.js?v=20';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smoothstep = (t) => t * t * (3 - 2 * t);
const FADE = 0.35; // частка розділу, за яку одне фото перетікає в інше

let stop = null;

/** Підписи для фото після першого: що є в цій квартирі. */
function captions(a) {
  const c = [];
  if (a.area) c.push({ big: `${fmtNum(a.area)} м²`, label: 'Площа', text: 'Простору тільки для вас.' });
  c.push(a.rooms === 0
    ? { big: 'Студія', label: 'Планування', text: 'Усе під рукою, нічого зайвого.' }
    : { big: `${a.rooms} ${plural(a.rooms, ['кімната', 'кімнати', 'кімнат'])}`, label: 'Планування', text: 'Окремі зони для сну й відпочинку.' });
  c.push({ big: `до ${a.guests} ${plural(a.guests, ['гостя', 'гостей', 'гостей'])}`, label: 'Гості', text: 'Комфортно для всієї компанії.' });
  if (a.floor) c.push({ big: `${a.floor} поверх`, label: 'Поверх', text: a.floor >= 5 ? 'Вид, заради якого хочеться повернутись.' : 'Без довгих сходів і очікування ліфта.' });
  if (a.amenities.length) c.push({ big: `${a.amenities.length} ${plural(a.amenities.length, ['зручність', 'зручності', 'зручностей'])}`, label: 'Зручності', text: a.amenities.slice(0, 3).join(', ') + '.' });
  c.push({
    big: `${fmtPrice(a.price)}`, label: 'Ціна за добу',
    text: a.min_nights > 1 ? `Мінімальний термін: ${a.min_nights} ${plural(a.min_nights, ['ніч', 'ночі', 'ночей'])}. Без передоплати.` : 'Без передоплати. Оплата при заселенні.',
  });
  return c;
}

export function tourHtml(a, place) {
  const photos = a.photos.map(safeUrl).filter(Boolean);
  if (photos.length < 2) return '';
  const caps = captions(a).slice(0, photos.length - 1);
  const shots = photos.slice(0, caps.length + 1);
  const n = shots.length;
  const pad = (i) => String(i).padStart(2, '0');

  return `
  <section class="story tour" id="tour" style="--n:${n}" aria-label="Огляд квартири">
    <div class="st-pin">
      ${shots.map((p, i) => `<img class="tr-shot" src="${esc(p)}" alt="" ${i > 1 ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async">`).join('')}
      <div class="tr-shade"></div>

      <div class="tr-intro" id="tr-intro">
        ${place ? `<p class="tr-kicker">${esc(place)}</p>` : ''}
        <h1 class="tr-title">${esc(a.title)}</h1>
        <p class="tr-price">від <b>${fmtPrice(a.price)}</b> / доба</p>
      </div>
      <div class="tr-hint" id="tr-hint"><span>Гортайте</span><i></i></div>

      ${caps.map((c, i) => `
      <div class="tr-cap" data-i="${i + 1}">
        <p class="tr-num">${pad(i + 1)} / ${pad(caps.length)} · ${esc(c.label)}</p>
        <h2>${esc(c.big)}</h2>
        <p class="tr-text">${esc(c.text)}</p>
      </div>`).join('')}

      <div class="tr-rail">${shots.map((_, i) => `<button type="button" data-i="${i}" aria-label="Фото ${i + 1}"><i></i></button>`).join('')}</div>
      <a class="tr-skip" href="#listing" id="tr-skip">Деталі й бронювання ${ICONS.next}</a>
    </div>
  </section>
  <div id="listing"></div>`;
}

export function unbindTour() {
  stop?.();
  stop = null;
}

export function bindTour() {
  unbindTour();
  const root = document.getElementById('tour');
  if (!root) return;
  const shots = [...root.querySelectorAll('.tr-shot')];
  const caps = [...root.querySelectorAll('.tr-cap')];
  const bars = [...root.querySelectorAll('.tr-rail i')];
  const intro = root.querySelector('#tr-intro'), hint = root.querySelector('#tr-hint');
  const n = shots.length;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const step = () => root.offsetHeight / n; // скільки прокрутки на одне фото
  const target = () => clamp((scrollY - root.offsetTop) / step(), 0, n - 1);
  let pos = target(), active = -1, raf = 0;

  const draw = () => {
    shots.forEach((s, j) => {
      const k = clamp((pos - j + FADE) / FADE);
      s.style.opacity = j === 0 ? 1 : smoothstep(k);
      if (!reduced) s.style.transform = `scale(${(1.1 - 0.1 * clamp((pos - j + FADE) / (1 + FADE))).toFixed(4)})`;
    });
    const cur = clamp(Math.floor(pos + FADE / 2), 0, n - 1);
    if (cur !== active) {
      active = cur;
      caps.forEach((c) => c.classList.toggle('on', +c.dataset.i === cur));
    }
    bars.forEach((b, i) => { b.style.width = `${clamp(pos - i + 1) * 100}%`; });
    const iv = 1 - clamp(pos / 0.45);
    intro.style.opacity = iv;
    hint.style.opacity = iv;
    if (!reduced) intro.style.transform = `translateY(${(-pos * 60).toFixed(1)}px)`;
  };

  // Не стрибаємо за прокруткою, а плавно «доганяємо» її, як на головній.
  const loop = () => {
    const t = target(), d = t - pos;
    pos = Math.abs(d) < 0.0005 || reduced ? t : pos + d * 0.1;
    draw();
    raf = pos === t ? 0 : requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', kick);
  draw();

  const go = (i) => scrollTo({ top: root.offsetTop + i * step() + 2, behavior: 'smooth' });
  root.querySelectorAll('.tr-rail button').forEach((b) => b.addEventListener('click', () => go(+b.dataset.i)));
  root.querySelector('#tr-skip').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('listing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  stop = () => {
    removeEventListener('scroll', kick);
    removeEventListener('resize', kick);
    cancelAnimationFrame(raf);
  };
}
