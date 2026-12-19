import { store } from './store.js?v=20';
import {
  $, $$, esc, fmtPrice, plural, roomsLabel, toast, telHref, tgHref, viberHref, safeUrl, isHexColor,
  nightsBetween, todayISO, addDaysISO, placeholder, ICONS,
} from './utils.js?v=20';
import { initAdmin, openAdminEntry } from './admin.js?v=20';
import { CONFIG } from './config.js?v=20';
import { storyHtml, bindStory, unbindStory } from './story.js?v=20';
import { legalHtml } from './legal.js?v=20';
import { tourHtml, bindTour, unbindTour } from './tour.js?v=20';

const state = {
  settings: null,
  apartments: [],
  isAdmin: false,
  filters: { district: '', rooms: '', maxPrice: '', sort: 'default' },
};

const app = $('#app');

// ---------------------------------------------------------------------
//  Завантаження і загальні елементи
// ---------------------------------------------------------------------
async function load() {
  state.isAdmin = await store.isAdmin().catch(() => false);
  [state.settings, state.apartments] = await Promise.all([
    store.getSettings(),
    store.listApartments({ all: state.isAdmin }),
  ]);
}

/** Перечитати дані й перемалювати сторінку (викликає адмінка після змін). */
export async function reload() {
  await load();
  applySettings();
  render();
}

function applySettings() {
  const s = state.settings;
  const accent = isHexColor(s.accent) ? s.accent : '#18181b';
  document.documentElement.style.setProperty('--accent', accent);
  // на темних блоках потрібен світлий акцент: темний колір бренду замінюємо світло-сірим
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  document.documentElement.style.setProperty('--hl', lum < 0.4 ? '#d4d4d8' : accent);

  const logo = safeUrl(s.logo_url);
  $('#logo-mark').innerHTML = logo
    ? `<img src="${esc(logo)}" alt="">`
    : `<span class="logo-letter">${esc((s.site_name || 'П').trim().charAt(0).toUpperCase())}</span>`;
  $('#logo-text').textContent = s.site_name;

  $('#top-actions').innerHTML = `
    ${s.phone ? `<a class="top-phone" href="${telHref(s.phone)}">${ICONS.phone}<span>${esc(s.phone)}</span></a>` : ''}
    ${CONFIG.STORY ? `<a class="btn sm primary top-cta" href="#catalog" id="top-book">Забронювати</a>` : ''}
    ${state.isAdmin ? `<button class="btn sm admin-btn" id="open-admin" type="button">${ICONS.gear}<span>Адмінка</span></button>` : ''}`;
  $('#open-admin')?.addEventListener('click', openAdminEntry);
  $('#top-book')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (currentAptId()) { $('#book')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    $('#catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const year = new Date().getFullYear();
  $('#footer').innerHTML = `
    <div class="wrap footer-in">
      <div class="footer-about">
        <b>${esc(s.site_name)}</b>
        ${s.city ? `<p class="muted">${esc(s.city)}</p>` : ''}
        ${s.about ? `<p class="muted pre">${esc(s.about)}</p>` : ''}
      </div>
      <div class="footer-contacts">${contactButtons(s)}</div>
    </div>
    <div class="wrap footer-bottom muted"><span>© ${year} ${esc(s.site_name)}</span><nav class="footer-legal"><a href="#/terms">Умови бронювання</a><a href="#/privacy">Політика конфіденційності</a></nav></div>`;
}

function contactButtons(s, big = false) {
  const cls = big ? 'btn' : 'btn sm';
  return [
    s.phone && `<a class="${cls} primary" href="${telHref(s.phone)}">${ICONS.phone}<span>Подзвонити</span></a>`,
    s.telegram && `<a class="${cls}" href="${tgHref(s.telegram)}" target="_blank" rel="noopener">${ICONS.tg}<span>Telegram</span></a>`,
    s.viber && `<a class="${cls}" href="${viberHref(s.viber)}">${ICONS.viber}<span>Viber</span></a>`,
  ].filter(Boolean).join('');
}

// ---------------------------------------------------------------------
//  Маршрути: #/  — каталог,  #/a/<id> — квартира
// ---------------------------------------------------------------------
function currentAptId() {
  const m = location.hash.match(/^#\/a\/([\w-]+)/);
  return m ? m[1] : null;
}

function render() {
  unbindStory();
  unbindTour();
  document.body.classList.remove('story-mode');
  const legal = location.hash.match(/^#\/(terms|privacy)$/);
  if (legal) {
    app.innerHTML = legalHtml(legal[1], state.settings);
    document.title = `${legal[1] === 'terms' ? 'Умови бронювання' : 'Політика конфіденційності'} · ${state.settings.site_name}`;
    renderMobileBar(null);
    return;
  }
  const id = currentAptId();
  if (id) renderApartment(id);
  else renderCatalog();
  renderMobileBar(id);
}

// ---------------------------------------------------------------------
//  Каталог
// ---------------------------------------------------------------------
function renderCatalog() {
  const s = state.settings;
  const f = state.filters;
  document.title = s.city ? `${s.site_name} · ${s.city}` : s.site_name;

  const districts = [...new Set(state.apartments.map((a) => a.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'uk'));
  if (f.district && !districts.includes(f.district)) f.district = '';

  const count = state.apartments.length;
  const minPrice = count ? Math.min(...state.apartments.map((a) => a.price).filter(Boolean)) : 0;
  const heroPhoto = safeUrl(state.apartments.find((a) => a.photos.length)?.photos[0]);

  const parts = CONFIG.STORY && state.apartments.some((a) => a.photos.length) ? storyHtml(state) : null;
  const story = parts ? parts.top : '';

  app.innerHTML = story + `
    ${story ? '' : `<section class="hero ${heroPhoto ? 'has-photo' : ''}">
      <div class="hero-bg" id="hero-bg"></div>
      <div class="hero-inner">
        ${s.city ? `<p class="eyebrow">${ICONS.pin}<span>${esc(s.city)}</span></p>` : ''}
        <h1>${esc(s.site_name)}</h1>
        ${s.tagline ? `<p class="lead">${esc(s.tagline)}</p>` : ''}
        <div class="hero-stats">
          ${count ? `<span><b>${count}</b> ${plural(count, ['квартира', 'квартири', 'квартир'])}</span>` : ''}
          ${minPrice ? `<span>від <b>${fmtPrice(minPrice)}</b> / доба</span>` : ''}
          <span>Без передоплати</span>
        </div>
        <div class="hero-actions">${contactButtons(s, true)}</div>
      </div>
    </section>`}

    ${story ? `<div class="catalog-head" id="catalog"><p class="st-kicker">Каталог</p><h2>ОБЕРІТЬ СВОЮ КВАРТИРУ<b>.</b></h2></div>` : ''}
    <section class="filters ${story ? 'plain' : ''}" aria-label="Фільтри">
      <label class="field">
        <span>Район</span>
        <select id="f-district">
          <option value="">Усі райони</option>
          ${districts.map((d) => `<option value="${esc(d)}" ${d === f.district ? 'selected' : ''}>${esc(d)}</option>`).join('')}
        </select>
      </label>
      <div class="field">
        <span>Кімнати</span>
        <div class="chips" id="f-rooms">
          ${[['', 'Усі'], ['1', '1'], ['2', '2'], ['3', '3+']]
            .map(([v, l]) => `<button type="button" class="chip ${f.rooms === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}
        </div>
      </div>
      <label class="field">
        <span>Ціна до, грн/доба</span>
        <input id="f-price" type="number" inputmode="numeric" min="0" step="50" placeholder="Будь-яка" value="${esc(f.maxPrice)}">
      </label>
      <label class="field">
        <span>Сортування</span>
        <select id="f-sort">
          <option value="default" ${f.sort === 'default' ? 'selected' : ''}>Рекомендовані</option>
          <option value="price-asc" ${f.sort === 'price-asc' ? 'selected' : ''}>Спочатку дешевші</option>
          <option value="price-desc" ${f.sort === 'price-desc' ? 'selected' : ''}>Спочатку дорожчі</option>
        </select>
      </label>
    </section>

    <div class="results-head">
      <h2>Квартири <span id="count" class="count"></span></h2>
      <button class="link" id="f-reset" type="button" hidden>Скинути фільтри</button>
    </div>
    <div class="grid" id="grid"></div>
    ${parts ? parts.bottom : ''}`;

  if (story) { document.body.classList.add('story-mode'); bindStory(state); }
  if (heroPhoto && $('#hero-bg')) $('#hero-bg').style.backgroundImage = `url(${JSON.stringify(heroPhoto)})`;

  $('#f-district').addEventListener('change', (e) => { f.district = e.target.value; renderGrid(); });
  $('#f-sort').addEventListener('change', (e) => { f.sort = e.target.value; renderGrid(); });
  $('#f-price').addEventListener('input', (e) => { f.maxPrice = e.target.value; renderGrid(); });
  $('#f-rooms').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    f.rooms = b.dataset.v;
    $$('.chip', $('#f-rooms')).forEach((c) => c.classList.toggle('on', c === b));
    renderGrid();
  });
  $('#f-reset').addEventListener('click', () => {
    state.filters = { district: '', rooms: '', maxPrice: '', sort: 'default' };
    renderCatalog();
  });
  renderGrid();
}

function filteredApartments() {
  const f = state.filters;
  const max = Number(f.maxPrice) || 0;
  const list = state.apartments.filter((a) => {
    if (f.district && a.district !== f.district) return false;
    if (f.rooms === '1' && a.rooms > 1) return false;
    if (f.rooms === '2' && a.rooms !== 2) return false;
    if (f.rooms === '3' && a.rooms < 3) return false;
    if (max && a.price > max) return false;
    return true;
  });
  if (f.sort === 'price-asc') list.sort((a, b) => a.price - b.price);
  if (f.sort === 'price-desc') list.sort((a, b) => b.price - a.price);
  return list;
}

function renderGrid() {
  const f = state.filters;
  const list = filteredApartments();
  const active = !!(f.district || f.rooms || f.maxPrice);
  $('#f-reset').hidden = !active;
  $('#count').textContent = list.length;

  if (!state.apartments.length) {
    $('#grid').innerHTML = `<div class="empty">${ICONS.home}<p><b>Квартир поки немає</b></p>
      <p class="muted">${state.isAdmin ? 'Додайте першу квартиру в адмінці.' : 'Зазирніть трохи пізніше або зателефонуйте нам.'}</p></div>`;
    return;
  }
  if (!list.length) {
    $('#grid').innerHTML = `<div class="empty">${ICONS.home}<p><b>За цими фільтрами нічого не знайдено</b></p>
      <p class="muted">Спробуйте змінити район, ціну або кількість кімнат.</p></div>`;
    return;
  }
  $('#grid').innerHTML = list.map(cardHtml).join('');
}

function cardHtml(a) {
  const photo = safeUrl(a.photos[0]);
  return `
    <a class="card" href="#/a/${esc(a.id)}">
      <div class="card-media">
        ${photo ? `<img src="${esc(photo)}" alt="${esc(a.title)}" loading="lazy">` : placeholder()}
        <div class="card-tags">
          <span class="badge">${roomsLabel(a.rooms)}</span>
          ${!a.published ? '<span class="badge warn">Приховано</span>' : ''}
        </div>
        ${a.photos.length > 1 ? `<span class="badge photos">${ICONS.camera}${a.photos.length}</span>` : ''}
        <span class="card-price"><b>${fmtPrice(a.price)}</b> / доба</span>
      </div>
      <div class="card-body">
        <h3>${esc(a.title)}</h3>
        <p class="card-meta">${ICONS.pin}<span>${esc([a.district, a.address].filter(Boolean).join(', ') || state.settings.city || '—')}</span></p>
        <ul class="card-specs">
          <li>${ICONS.users}до ${a.guests}</li>
          ${a.area ? `<li>${ICONS.ruler}${esc(a.area)} м²</li>` : ''}
          ${a.floor ? `<li>${ICONS.layers}${esc(a.floor)} пов.</li>` : ''}
        </ul>
      </div>
    </a>`;
}

// ---------------------------------------------------------------------
//  Сторінка квартири
// ---------------------------------------------------------------------
async function renderApartment(id) {
  let a = state.apartments.find((x) => x.id === id);
  if (!a) a = await store.getApartment(id).catch(() => null);
  if (currentAptId() !== id) return; // користувач уже пішов з цієї сторінки
  const s = state.settings;

  if (!a) {
    document.title = s.site_name;
    app.innerHTML = `<div class="empty page-empty">${ICONS.home}<p><b>Квартиру не знайдено</b></p>
      <p class="muted">Можливо, її вже зняли з оренди.</p><a class="btn primary" href="#/">До всіх квартир</a></div>`;
    return;
  }
  document.title = `${a.title} · ${s.site_name}`;

  const place = [a.district, a.address].filter(Boolean).join(', ') || s.city;
  // Якщо в адресі вже є місто («м. Львів, ...»), місто з налаштувань не додаємо.
  const hasCity = /(^|,\s*)(м\.|місто\s|с\.|село\s|смт)|област/i.test(a.address);
  const mapQuery = (hasCity ? [a.address] : [s.city, a.address]).filter(Boolean).join(', ');
  const facts = [
    [ICONS.door, a.rooms === 0 ? 'Студія' : `${a.rooms} ${plural(a.rooms, ['кімната', 'кімнати', 'кімнат'])}`],
    [ICONS.users, `до ${a.guests} ${plural(a.guests, ['гостя', 'гостей', 'гостей'])}`],
    a.area ? [ICONS.ruler, `${a.area} м²`] : null,
    a.floor ? [ICONS.layers, `${a.floor} поверх`] : null,
    a.min_nights > 1 ? [ICONS.lock, `від ${a.min_nights} ${plural(a.min_nights, ['ночі', 'ночей', 'ночей'])}`] : null,
  ].filter(Boolean);

  const tour = tourHtml(a, place);
  const others = state.apartments.filter((x) => x.id !== a.id && x.published !== false);
  app.innerHTML = tour + `
    <a class="back" href="#/">${ICONS.back}<span>Усі квартири</span></a>
    <header class="apt-top">
      ${!a.published ? '<span class="tag warn">Приховано: гості цю квартиру не бачать</span>' : ''}
      <h1>${esc(a.title)}</h1>
      ${place ? `<p class="apt-place">${ICONS.pin}<span>${esc(place)}</span></p>` : ''}
    </header>
    ${galleryHtml(a)}
    <div class="apt">
      <div class="apt-main">
        <ul class="facts">${facts.map(([ic, t]) => `<li>${ic}<span>${esc(t)}</span></li>`).join('')}</ul>
        ${a.description ? `<section class="block"><h2>Про квартиру</h2><p class="pre">${esc(a.description)}</p></section>` : ''}
        ${a.amenities.length ? `<section class="block"><h2>Зручності</h2>
          <ul class="amenities">${a.amenities.map((x) => `<li>${ICONS.check}<span>${esc(x)}</span></li>`).join('')}</ul></section>` : ''}
        ${a.address ? `<section class="block"><h2>Розташування</h2>
          <p class="muted">${esc(place)}</p>
          <div class="map"><iframe title="Карта" loading="lazy" referrerpolicy="no-referrer-when-downgrade"
            src="https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed"></iframe></div></section>` : ''}
      </div>
      <aside class="apt-side">
        <div class="book-card" id="book">${bookingHtml(a)}</div>
      </aside>
    </div>
    ${others.length ? `<section class="others">
      <div class="results-head"><h2>Інші квартири <span class="count">${others.length}</span></h2></div>
      <div class="grid">${others.map(cardHtml).join('')}</div>
    </section>` : ''}`;

  bindGallery(a);
  bindBooking(a);
  if (tour) { document.body.classList.add('story-mode'); bindTour(); }
}

/** Мозаїка фото на ПК; на телефоні — каруселька з гортанням пальцем. */
function galleryHtml(a) {
  const photos = a.photos.map(safeUrl).filter(Boolean);
  if (!photos.length) return `<div class="gallery"><div class="bento b1">${placeholder('big')}</div></div>`;
  const n = Math.min(photos.length, 5);
  return `
    <div class="gallery">
    <div class="bento b${n}" id="bento">
      ${photos.map((p, i) => `
        <button type="button" class="b-item" data-i="${i}" aria-label="Фото ${i + 1}">
          <img src="${esc(p)}" alt="${i === 0 ? esc(a.title) : ''}" ${i > 0 ? 'loading="lazy"' : ''}></button>`).join('')}
    </div>
    ${photos.length > 1 ? `
      <div class="bento-bar">
        <span class="b-count" id="b-count">1 / ${photos.length}</span>
        <button type="button" class="b-all" id="b-all">${ICONS.grid}<span>Усі фото · ${photos.length}</span></button>
      </div>` : ''}
    </div>`;
}

function bindGallery(a) {
  const photos = a.photos.map(safeUrl).filter(Boolean);
  const bento = $('#bento');
  if (!bento) return;
  bento.addEventListener('click', (e) => {
    const b = e.target.closest('.b-item');
    if (b) openLightbox(photos, Number(b.dataset.i));
  });
  $('#b-all')?.addEventListener('click', () => openLightbox(photos, 0));
  const count = $('#b-count');
  if (count) {
    bento.addEventListener('scroll', () => {
      const i = Math.round(bento.scrollLeft / bento.clientWidth);
      count.textContent = `${Math.min(i + 1, photos.length)} / ${photos.length}`;
    }, { passive: true });
  }
}

function swipe(el, cb) {
  let x0 = null, y0 = null;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) cb(dx < 0 ? 1 : -1);
    x0 = null;
  });
}

function openLightbox(photos, start) {
  let i = start;
  const el = document.createElement('div');
  el.className = 'lightbox';
  el.innerHTML = `
    <img alt="">
    <button class="lb-close" type="button" aria-label="Закрити">${ICONS.x}</button>
    ${photos.length > 1 ? `
      <button class="lb-nav prev" type="button" aria-label="Попереднє">${ICONS.back}</button>
      <button class="lb-nav next" type="button" aria-label="Наступне">${ICONS.next}</button>
      <span class="lb-count"></span>` : ''}`;
  document.body.appendChild(el);
  document.body.classList.add('no-scroll');
  const img = $('img', el);
  const show = (n) => {
    i = (n + photos.length) % photos.length;
    img.src = photos[i];
    const c = $('.lb-count', el);
    if (c) c.textContent = `${i + 1} / ${photos.length}`;
  };
  const close = () => {
    el.remove();
    document.body.classList.remove('no-scroll');
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(i - 1);
    if (e.key === 'ArrowRight') show(i + 1);
  };
  document.addEventListener('keydown', onKey);
  el.addEventListener('click', (e) => {
    if (e.target.closest('.lb-close') || e.target === el) close();
    if (e.target.closest('.lb-nav.prev')) show(i - 1);
    if (e.target.closest('.lb-nav.next')) show(i + 1);
  });
  swipe(el, (dir) => show(i + dir));
  show(i);
}

// ---------------------------------------------------------------------
//  Заявка на бронювання
// ---------------------------------------------------------------------
function bookingHtml(a) {
  const today = todayISO();
  const mn = a.min_nights || 1;
  const guests = Array.from({ length: Math.max(1, a.guests) }, (_, k) => k + 1);
  return `
    <div class="price-line"><b>${fmtPrice(a.price)}</b><span>/ доба</span></div>
    ${mn > 1 ? `<p class="min-note">${ICONS.lock}<span>Мінімальний термін: ${mn} ${plural(mn, ['ніч', 'ночі', 'ночей'])}</span></p>` : ''}
    <form id="book-form" novalidate>
      <div class="row2">
        <label class="field"><span>Заїзд</span><input type="date" name="check_in" min="${today}" value="${today}" required></label>
        <label class="field"><span>Виїзд</span><input type="date" name="check_out" min="${addDaysISO(today, mn)}" value="${addDaysISO(today, mn)}" required></label>
      </div>
      <label class="field"><span>Гостей</span>
        <select name="guests">${guests.map((g) => `<option value="${g}" ${g === Math.min(2, a.guests) ? 'selected' : ''}>${g}</option>`).join('')}</select>
      </label>
      <label class="field"><span>Ваше ім'я</span><input name="name" required maxlength="100" autocomplete="name" placeholder="Як до вас звертатися"></label>
      <label class="field"><span>Телефон</span><input name="phone" type="tel" required maxlength="30" autocomplete="tel" placeholder="+380 __ ___ __ __"></label>
      <label class="field"><span>Коментар <i class="muted">(необов'язково)</i></span>
        <textarea name="comment" rows="2" maxlength="1000" placeholder="Час заїзду, побажання"></textarea></label>
      <div class="total" id="total"></div>
      <p class="error" id="book-err" hidden></p>
      <button class="btn primary block" type="submit">Залишити заявку</button>
      <p class="small muted center">Оплата зараз не потрібна. Ми зателефонуємо, щоб підтвердити бронювання.</p>
      <p class="small muted center consent">Надсилаючи заявку, ви погоджуєтесь з <a href="#/terms">умовами бронювання</a> і <a href="#/privacy">політикою конфіденційності</a>.</p>
    </form>`;
}

function bindBooking(a) {
  const form = $('#book-form');
  if (!form) return;
  const ci = form.check_in, co = form.check_out;
  const updateTotal = () => {
    const mn = a.min_nights || 1;
    if (ci.value) co.min = addDaysISO(ci.value, mn);
    if (ci.value && co.value && nightsBetween(ci.value, co.value) < mn) co.value = addDaysISO(ci.value, mn);
    const n = nightsBetween(ci.value, co.value);
    $('#total').innerHTML = n > 0
      ? `<span>${fmtPrice(a.price)} × ${n} ${plural(n, ['доба', 'доби', 'діб'])}</span><b>${fmtPrice(a.price * n)}</b>`
      : '';
  };
  ci.addEventListener('change', updateTotal);
  co.addEventListener('change', updateTotal);
  updateTotal();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#book-err');
    const fail = (msg) => { err.textContent = msg; err.hidden = false; };
    err.hidden = true;

    const data = {
      apartment_id: a.id,
      apartment_title: a.title.slice(0, 200),
      check_in: ci.value,
      check_out: co.value,
      guests: Number(form.guests.value) || 1,
      name: form.name.value.trim(),
      phone: form.phone.value.trim(),
      comment: form.comment.value.trim(),
    };
    if (!data.check_in || !data.check_out || nightsBetween(data.check_in, data.check_out) < 1) return fail('Оберіть дати заїзду та виїзду.');
    const mn = a.min_nights || 1;
    if (nightsBetween(data.check_in, data.check_out) < mn) return fail(`Мінімальний термін оренди: ${mn} ${plural(mn, ['ніч', 'ночі', 'ночей'])}.`);
    if (data.check_in < todayISO()) return fail('Дата заїзду вже минула.');
    if (!data.name) return fail("Вкажіть ваше ім'я.");
    const digits = data.phone.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 13) return fail('Перевірте номер телефону.');

    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    btn.textContent = 'Надсилаємо…';
    try {
      // У демо-режимі id квартир не схожі на uuid, тому не передаємо їх у базу.
      if (!/^[0-9a-f-]{36}$/i.test(String(data.apartment_id))) data.apartment_id = null;
      await store.createBooking(data);
      const n = nightsBetween(data.check_in, data.check_out);
      $('#book').innerHTML = `
        <div class="success">
          <div class="success-ic">${ICONS.check}</div>
          <h3>Заявку надіслано!</h3>
          <p>${esc(data.name)}, ми зателефонуємо на <b>${esc(data.phone)}</b> найближчим часом, щоб підтвердити бронювання.</p>
          <p class="muted small">${esc(a.title)} · ${n} ${plural(n, ['доба', 'доби', 'діб'])} · ${fmtPrice(a.price * n)}</p>
          <button class="btn block" type="button" id="book-again">Нова заявка</button>
        </div>`;
      $('#book-again').addEventListener('click', () => {
        $('#book').innerHTML = bookingHtml(a);
        bindBooking(a);
      });
    } catch (ex) {
      console.error(ex);
      fail('Не вдалося надіслати заявку. Спробуйте ще раз або зателефонуйте нам.');
      btn.disabled = false;
      btn.textContent = 'Залишити заявку';
    }
  });
}

// ---------------------------------------------------------------------
//  Нижня панель на телефоні
// ---------------------------------------------------------------------
function renderMobileBar(aptId) {
  const bar = $('#mobilebar');
  const s = state.settings;
  const a = aptId && state.apartments.find((x) => x.id === aptId);
  if (a) {
    bar.innerHTML = `
      <div class="mb-price"><b>${fmtPrice(a.price)}</b><span class="muted">/ доба</span></div>
      ${s.phone ? `<a class="btn icon-only" href="${telHref(s.phone)}" aria-label="Подзвонити">${ICONS.phone}</a>` : ''}
      <button class="btn primary" type="button" id="mb-book">Забронювати</button>`;
    $('#mb-book').addEventListener('click', () => {
      $('#book')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => $('#book-form [name=name]')?.focus({ preventScroll: true }), 500);
    });
  } else {
    bar.innerHTML = contactButtons(s);
  }
  document.body.classList.toggle('has-mobilebar', !!bar.innerHTML.trim());
}

// ---------------------------------------------------------------------
//  Старт
// ---------------------------------------------------------------------
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
});
$('#logo').addEventListener('click', () => {
  if (location.hash && location.hash !== '#/') location.hash = '#/';
});
initAdmin({ reload, getState: () => state });

reload().catch((e) => {
  console.error(e);
  app.innerHTML = `<div class="empty page-empty"><p><b>Не вдалося завантажити сайт</b></p>
    <p class="muted">Перевірте інтернет і оновіть сторінку.</p></div>`;
  toast(e.message, 'err');
});
