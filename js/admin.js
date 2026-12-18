// Адмінка: відкривається після N натискань на лого + пароль.
// Права перевіряє сервер (Supabase RLS), прихований вхід — лише для зручності.

import { store, isDemo, normApt } from './store.js?v=16';
import { CONFIG } from './config.js?v=16';
import {
  $, $$, esc, fmtPrice, plural, toast, modal, safeUrl, isHexColor, telHref, fmtDate, fmtDateTime,
  nightsBetween, placeholder, ICONS,
} from './utils.js?v=16';

const AMENITIES = [
  'Wi‑Fi', 'Кондиціонер', 'Світло під час відключень', 'Пральна машина', 'Кухня', 'Бойлер',
  'Smart TV', 'Балкон', 'Паркування', 'Праска', 'Фен', 'Дитяче ліжечко', 'Можна з тваринами',
  'Безконтактне заселення',
];
const STATUS = { new: 'Нова', confirmed: 'Підтверджена', cancelled: 'Скасована' };

let ctx; // { reload, getState }

export function initAdmin(c) {
  ctx = c;
  let taps = 0, timer;
  $('#logo').addEventListener('click', () => {
    taps++;
    clearTimeout(timer);
    timer = setTimeout(() => (taps = 0), 2000);
    if (taps >= (CONFIG.LOGO_TAPS || 5)) {
      taps = 0;
      openAdminEntry();
    }
  });
}

export async function openAdminEntry() {
  if ($('#modal-root .admin')) return;
  if (await store.isAdmin().catch(() => false)) openPanel();
  else openLogin();
}

const loading = `<div class="loading"><span class="spinner"></span></div>`;
const fail = (body, e) => {
  console.error(e);
  body.innerHTML = `<div class="empty"><p><b>Помилка</b></p><p class="muted">${esc(e.message)}</p></div>`;
};

// ---------------------------------------------------------------------
//  Вхід
// ---------------------------------------------------------------------
function openLogin() {
  const { el, close } = modal(`
    <form class="login" id="login-form">
      <div class="login-ic">${ICONS.lock}</div>
      <h2>Вхід для власника</h2>
      <input type="text" name="username" autocomplete="username" value="${esc(CONFIG.ADMIN_EMAIL)}" hidden>
      <label class="field"><span>Пароль</span>
        <input type="password" name="pw" required autocomplete="current-password"></label>
      ${isDemo ? '<p class="small muted">Демо-режим: пароль <b>demo</b></p>' : ''}
      <p class="error" id="login-err" hidden></p>
      <div class="row-end">
        <button type="button" class="btn ghost" data-close>Скасувати</button>
        <button type="submit" class="btn primary">Увійти</button>
      </div>
    </form>`);
  const form = $('#login-form', el);
  form.pw.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    const err = $('#login-err', el);
    btn.disabled = true;
    err.hidden = true;
    try {
      await store.signIn(form.pw.value);
      close();
      await ctx.reload();
      openPanel();
      toast('Ви увійшли в адмінку');
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
      form.pw.select();
    } finally {
      btn.disabled = false;
    }
  });
}

// ---------------------------------------------------------------------
//  Панель
// ---------------------------------------------------------------------
function openPanel() {
  const { el, close } = modal(`
    <div class="admin">
      <header class="admin-top">
        <div class="admin-title">${ICONS.gear}<h2>Адмінка</h2>${isDemo ? '<span class="tag">демо</span>' : ''}</div>
        <nav class="tabs" role="tablist">
          <button type="button" data-tab="apts" class="on">Квартири</button>
          <button type="button" data-tab="bookings">Заявки <span class="pill" id="new-count" hidden></span></button>
          <button type="button" data-tab="settings">Налаштування</button>
        </nav>
        <div class="admin-actions">
          <button type="button" class="btn ghost sm" id="logout">Вийти</button>
          <button type="button" class="icon-btn" data-close aria-label="Закрити">${ICONS.x}</button>
        </div>
      </header>
      <div class="admin-body" id="admin-body"></div>
    </div>`, 'full');

  const body = $('#admin-body', el);
  const tabs = { apts: tabApts, bookings: tabBookings, settings: tabSettings };
  const show = (name) => {
    $$('.tabs button', el).forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    body.scrollTop = 0;
    tabs[name](body, el);
  };
  $('.tabs', el).addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) show(b.dataset.tab);
  });
  $('#logout', el).addEventListener('click', async () => {
    await store.signOut();
    close();
    await ctx.reload();
    toast('Ви вийшли з адмінки');
  });
  show('apts');
  updateNewCount(el);
}

async function updateNewCount(el) {
  try {
    const n = (await store.listBookings()).filter((b) => b.status === 'new').length;
    const pill = $('#new-count', el);
    if (!pill) return;
    pill.textContent = n;
    pill.hidden = !n;
  } catch { /* не критично */ }
}

// ---------------------------------------------------------------------
//  Квартири: список
// ---------------------------------------------------------------------
async function tabApts(body) {
  body.innerHTML = loading;
  let list;
  try {
    list = await store.listApartments({ all: true });
  } catch (e) {
    return fail(body, e);
  }

  body.innerHTML = `
    <div class="admin-bar">
      <p class="muted">${list.length} ${plural(list.length, ['квартира', 'квартири', 'квартир'])}</p>
      <button type="button" class="btn primary" id="add-apt">${ICONS.plus}<span>Додати квартиру</span></button>
    </div>
    ${list.length ? `<ul class="adm-list">${list.map((a, i) => `
      <li class="adm-row ${a.published ? '' : 'off'}" data-id="${esc(a.id)}">
        <div class="adm-thumb">${safeUrl(a.photos[0]) ? `<img src="${esc(safeUrl(a.photos[0]))}" alt="">` : placeholder('sm')}</div>
        <div class="adm-info">
          <b>${esc(a.title || 'Без назви')}</b>
          <span class="muted small">${esc(a.district || 'Район не вказано')} · ${fmtPrice(a.price)} · ${a.photos.length} фото</span>
        </div>
        <label class="switch" title="Показувати на сайті">
          <input type="checkbox" data-act="pub" ${a.published ? 'checked' : ''}><span></span>
          <em class="small">${a.published ? 'На сайті' : 'Приховано'}</em>
        </label>
        <div class="adm-btns">
          <button type="button" class="icon-btn" data-act="up" ${i === 0 ? 'disabled' : ''} aria-label="Вище">${ICONS.up}</button>
          <button type="button" class="icon-btn" data-act="down" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Нижче">${ICONS.down}</button>
          <button type="button" class="btn sm" data-act="edit">Редагувати</button>
          <button type="button" class="icon-btn danger" data-act="del" aria-label="Видалити">${ICONS.trash}</button>
        </div>
      </li>`).join('')}</ul>`
    : `<div class="empty">${ICONS.home}<p><b>Квартир ще немає</b></p><p class="muted">Натисніть «Додати квартиру».</p></div>`}`;

  $('#add-apt', body).addEventListener('click', () => editApt(body, null));

  $('.adm-list', body)?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.dataset.act === 'pub') return;
    const id = btn.closest('.adm-row').dataset.id;
    const i = list.findIndex((a) => a.id === id);
    const a = list[i];
    try {
      if (btn.dataset.act === 'edit') return editApt(body, a);
      if (btn.dataset.act === 'del') {
        if (!confirm(`Видалити «${a.title}» разом з усіма фото? Це не можна скасувати.`)) return;
        await store.deleteApartment(id);
        toast('Квартиру видалено');
      }
      if (btn.dataset.act === 'up' || btn.dataset.act === 'down') {
        const j = btn.dataset.act === 'up' ? i - 1 : i + 1;
        [list[i], list[j]] = [list[j], list[i]];
        await store.reorder(list.map((x) => x.id));
      }
      await ctx.reload();
      tabApts(body);
    } catch (ex) {
      toast(ex.message, 'err');
    }
  });

  $('.adm-list', body)?.addEventListener('change', async (e) => {
    if (e.target.dataset.act !== 'pub') return;
    const id = e.target.closest('.adm-row').dataset.id;
    const a = list.find((x) => x.id === id);
    try {
      await store.saveApartment({ ...a, published: e.target.checked });
      toast(e.target.checked ? 'Квартира знову на сайті' : 'Квартиру приховано');
      await ctx.reload();
      tabApts(body);
    } catch (ex) {
      e.target.checked = !e.target.checked;
      toast(ex.message, 'err');
    }
  });
}

// ---------------------------------------------------------------------
//  Квартири: редагування
// ---------------------------------------------------------------------
function editApt(body, apt) {
  const a = normApt(apt ? JSON.parse(JSON.stringify(apt)) : { published: true });
  const added = [];   // фото, завантажені в цьому сеансі редагування
  const removed = []; // старі фото, які треба видалити після збереження
  const districts = [...new Set(ctx.getState().apartments.map((x) => x.district).filter(Boolean))];
  const extra = a.amenities.filter((x) => !AMENITIES.includes(x));

  body.innerHTML = `
    <form class="editor" id="ed" novalidate>
      <div class="admin-bar">
        <button type="button" class="btn ghost sm" data-back>${ICONS.back}<span>До списку</span></button>
        <h3>${apt ? 'Редагування квартири' : 'Нова квартира'}</h3>
      </div>

      <section class="ed-sec">
        <h4>Фото</h4>
        <p class="small muted">Перше фото — головне, воно показується в каталозі. Можна вибрати кілька фото одразу.</p>
        <div class="ph-grid" id="ph-grid"></div>
        <label class="btn upload">${ICONS.upload}<span>Додати фото</span>
          <input type="file" accept="image/*" multiple hidden id="ph-input"></label>
        <p class="small muted" id="ph-status"></p>
      </section>

      <section class="ed-sec">
        <h4>Основне</h4>
        <label class="field"><span>Назва *</span>
          <input name="title" required maxlength="120" placeholder="Напр.: 2-кімнатна квартира біля центру"></label>
        <div class="row2">
          <label class="field"><span>Ціна за добу, грн *</span><input name="price" type="number" min="0" step="10" inputmode="numeric" required></label>
          <label class="field"><span>Район</span><input name="district" list="dl-districts" maxlength="60" placeholder="Напр.: Центр">
            <datalist id="dl-districts">${districts.map((d) => `<option value="${esc(d)}">`).join('')}</datalist></label>
        </div>
        <label class="field"><span>Адреса <i class="muted">(для карти)</i></span>
          <input name="address" maxlength="160" placeholder="вул. Шевченка, 10"></label>
        <div class="row4">
          <label class="field"><span>Кімнат <i class="muted">(0 = студія)</i></span><input name="rooms" type="number" min="0" max="20" inputmode="numeric"></label>
          <label class="field"><span>Гостей до</span><input name="guests" type="number" min="1" max="30" inputmode="numeric"></label>
          <label class="field"><span>Поверх</span><input name="floor" type="number" min="-2" max="100" inputmode="numeric"></label>
          <label class="field"><span>Площа, м²</span><input name="area" type="number" min="0" step="0.1" inputmode="decimal"></label>
          <label class="field"><span>Мінімум ночей</span><input name="min_nights" type="number" min="1" max="60" inputmode="numeric"></label>
        </div>
        <label class="field"><span>Опис</span>
          <textarea name="description" rows="6" maxlength="3000" placeholder="Що є в квартирі, що поруч, умови заселення"></textarea></label>
      </section>

      <section class="ed-sec">
        <h4>Зручності</h4>
        <div class="am-grid">${AMENITIES.map((x) => `
          <label class="check"><input type="checkbox" name="am" value="${esc(x)}" ${a.amenities.includes(x) ? 'checked' : ''}><span>${esc(x)}</span></label>`).join('')}
        </div>
        <label class="field"><span>Інші зручності <i class="muted">(через кому)</i></span>
          <input name="am_extra" maxlength="300" placeholder="Мікрохвильовка, джакузі"></label>
      </section>

      <section class="ed-sec">
        <label class="check big"><input type="checkbox" name="published"><span>Показувати на сайті</span></label>
      </section>

      <p class="error" id="ed-err" hidden></p>
      <div class="ed-foot">
        <button type="button" class="btn ghost" data-back>Скасувати</button>
        <button type="submit" class="btn primary" id="ed-save">Зберегти</button>
      </div>
    </form>`;

  const form = $('#ed', body);
  form.title.value = a.title;
  form.price.value = a.price || '';
  form.district.value = a.district;
  form.address.value = a.address;
  form.rooms.value = a.rooms;
  form.guests.value = a.guests;
  form.floor.value = a.floor ?? '';
  form.area.value = a.area ?? '';
  form.min_nights.value = a.min_nights || 1;
  form.description.value = a.description;
  form.am_extra.value = extra.join(', ');
  form.published.checked = a.published;

  const grid = $('#ph-grid', body);
  const drawPhotos = () => {
    grid.innerHTML = a.photos.length
      ? a.photos.map((u, i) => `
        <div class="ph-item ${i === 0 ? 'main' : ''}" data-i="${i}">
          <img src="${esc(safeUrl(u))}" alt="">
          <span class="ph-badge">${i === 0 ? 'Головне' : i + 1}</span>
          <div class="ph-tools">
            ${i > 0 ? `<button type="button" data-p="main" title="Зробити головним">★</button>
                       <button type="button" data-p="left" title="Лівіше">←</button>` : ''}
            ${i < a.photos.length - 1 ? `<button type="button" data-p="right" title="Правіше">→</button>` : ''}
            <button type="button" data-p="del" class="danger" title="Видалити">✕</button>
          </div>
        </div>`).join('')
      : `<div class="ph-empty">${ICONS.upload}<span>Фото ще немає</span></div>`;
  };
  drawPhotos();

  grid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    const i = Number(b.closest('.ph-item').dataset.i);
    const p = a.photos;
    if (b.dataset.p === 'main') p.unshift(...p.splice(i, 1));
    if (b.dataset.p === 'left') [p[i - 1], p[i]] = [p[i], p[i - 1]];
    if (b.dataset.p === 'right') [p[i + 1], p[i]] = [p[i], p[i + 1]];
    if (b.dataset.p === 'del') {
      const [url] = p.splice(i, 1);
      const k = added.indexOf(url);
      if (k >= 0) {
        added.splice(k, 1);
        store.removePhoto(url).catch(() => {});
      } else removed.push(url);
    }
    drawPhotos();
  });

  const input = $('#ph-input', body);
  const status = $('#ph-status', body);
  const saveBtn = $('#ed-save', body);
  input.addEventListener('change', async () => {
    const files = [...input.files];
    input.value = '';
    if (!files.length) return;
    saveBtn.disabled = true;
    for (let k = 0; k < files.length; k++) {
      status.textContent = `Завантаження ${k + 1} з ${files.length}…`;
      try {
        const url = await store.uploadPhoto(files[k]);
        a.photos.push(url);
        added.push(url);
        drawPhotos();
      } catch (ex) {
        toast(ex.message, 'err');
      }
    }
    status.textContent = '';
    saveBtn.disabled = false;
  });

  const leave = async () => {
    if (added.length) await Promise.all(added.map((u) => store.removePhoto(u).catch(() => {})));
    tabApts(body);
  };
  $$('[data-back]', body).forEach((b) => b.addEventListener('click', leave));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#ed-err', body);
    err.hidden = true;
    const num = (v) => (v === '' || v == null ? null : Number(v));
    const data = {
      ...a,
      title: form.title.value.trim(),
      price: Math.max(0, Math.round(Number(form.price.value) || 0)),
      district: form.district.value.trim(),
      address: form.address.value.trim(),
      rooms: Math.min(20, Math.max(0, Math.round(num(form.rooms.value) ?? 1))),
      guests: Math.min(30, Math.max(1, Math.round(num(form.guests.value) ?? 2))),
      floor: num(form.floor.value) == null ? null : Math.round(num(form.floor.value)),
      area: num(form.area.value),
      min_nights: Math.min(60, Math.max(1, Math.round(num(form.min_nights.value) ?? 1))),
      description: form.description.value.trim(),
      amenities: [
        ...$$('input[name=am]:checked', form).map((c) => c.value),
        ...form.am_extra.value.split(',').map((x) => x.trim()).filter(Boolean),
      ],
      published: form.published.checked,
    };
    if (!data.title) { err.textContent = 'Вкажіть назву квартири.'; err.hidden = false; form.title.focus(); return; }
    if (!data.price) { err.textContent = 'Вкажіть ціну за добу.'; err.hidden = false; form.price.focus(); return; }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Зберігаємо…';
    try {
      await store.saveApartment(data);
      added.length = 0;
      await Promise.all(removed.map((u) => store.removePhoto(u).catch(() => {})));
      toast('Збережено');
      await ctx.reload();
      tabApts(body);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
      saveBtn.disabled = false;
      saveBtn.textContent = 'Зберегти';
    }
  });
}

// ---------------------------------------------------------------------
//  Заявки
// ---------------------------------------------------------------------
async function tabBookings(body, panel) {
  body.innerHTML = loading;
  let list;
  try {
    list = await store.listBookings();
  } catch (e) {
    return fail(body, e);
  }
  updateNewCount(panel);

  if (!list.length) {
    body.innerHTML = `<div class="empty">${ICONS.phone}<p><b>Заявок поки немає</b></p>
      <p class="muted">Коли гість залишить заявку на сторінці квартири, вона з'явиться тут.</p></div>`;
    return;
  }

  body.innerHTML = `
    <div class="admin-bar"><p class="muted">${list.length} ${plural(list.length, ['заявка', 'заявки', 'заявок'])}</p></div>
    <ul class="bk-list">${list.map((b) => {
      const n = nightsBetween(b.check_in, b.check_out);
      return `
      <li class="bk ${esc(b.status)}" data-id="${esc(b.id)}">
        <div class="bk-head">
          <span class="status ${esc(b.status)}">${STATUS[b.status] || esc(b.status)}</span>
          <span class="muted small">${fmtDateTime(b.created_at)}</span>
        </div>
        <b class="bk-apt">${b.apartment_id ? `<a href="#/a/${esc(b.apartment_id)}" data-close>${esc(b.apartment_title || 'Квартира')}</a>` : esc(b.apartment_title || 'Квартира')}</b>
        <p>${fmtDate(b.check_in)} → ${fmtDate(b.check_out)}${n > 0 ? ` · ${n} ${plural(n, ['доба', 'доби', 'діб'])}` : ''} · ${b.guests || 1} ${plural(b.guests || 1, ['гість', 'гості', 'гостей'])}</p>
        <p><b>${esc(b.name)}</b> · <a href="${telHref(b.phone)}">${esc(b.phone)}</a></p>
        ${b.comment ? `<p class="muted pre">${esc(b.comment)}</p>` : ''}
        <div class="bk-actions">
          <a class="btn sm primary" href="${telHref(b.phone)}">${ICONS.phone}<span>Подзвонити</span></a>
          <select data-act="status" aria-label="Статус">
            ${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === b.status ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
          <button type="button" class="icon-btn danger" data-act="del" aria-label="Видалити">${ICONS.trash}</button>
        </div>
      </li>`;
    }).join('')}</ul>`;

  const ul = $('.bk-list', body);
  ul.addEventListener('change', async (e) => {
    if (e.target.dataset.act !== 'status') return;
    const id = e.target.closest('.bk').dataset.id;
    try {
      await store.updateBooking(id, { status: e.target.value });
      toast('Статус змінено');
      tabBookings(body, panel);
    } catch (ex) {
      toast(ex.message, 'err');
    }
  });
  ul.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act=del]');
    if (!b) return;
    if (!confirm('Видалити цю заявку?')) return;
    try {
      await store.deleteBooking(b.closest('.bk').dataset.id);
      toast('Заявку видалено');
      tabBookings(body, panel);
    } catch (ex) {
      toast(ex.message, 'err');
    }
  });
}

// ---------------------------------------------------------------------
//  Налаштування сайту
// ---------------------------------------------------------------------
async function tabSettings(body) {
  body.innerHTML = loading;
  let s;
  try {
    s = await store.getSettings();
  } catch (e) {
    return fail(body, e);
  }
  let logo = s.logo_url;
  const oldLogo = s.logo_url;
  const uploaded = [];

  body.innerHTML = `
    <form class="editor" id="st" novalidate>
      <section class="ed-sec">
        <h4>Сайт</h4>
        <label class="field"><span>Назва сайту *</span><input name="site_name" required maxlength="60"></label>
        <label class="field"><span>Підзаголовок</span><input name="tagline" maxlength="160"></label>
        <label class="field"><span>Місто</span><input name="city" maxlength="60"></label>
        <label class="field"><span>Про нас <i class="muted">(внизу сайту)</i></span><textarea name="about" rows="3" maxlength="600"></textarea></label>
      </section>

      <section class="ed-sec">
        <h4>Контакти</h4>
        <div class="row2">
          <label class="field"><span>Телефон</span><input name="phone" type="tel" maxlength="30" placeholder="+380 67 123 45 67"></label>
          <label class="field"><span>Viber <i class="muted">(номер)</i></span><input name="viber" type="tel" maxlength="30" placeholder="+380671234567"></label>
        </div>
        <label class="field"><span>Telegram <i class="muted">(username без @)</i></span><input name="telegram" maxlength="64" placeholder="my_apartments"></label>
      </section>

      <section class="ed-sec">
        <h4>Вигляд</h4>
        <div class="logo-edit">
          <div class="logo-prev" id="logo-prev"></div>
          <div class="logo-btns">
            <label class="btn sm upload">${ICONS.upload}<span>Завантажити лого</span><input type="file" accept="image/*" hidden id="logo-input"></label>
            <button type="button" class="btn ghost sm" id="logo-del">Прибрати лого</button>
          </div>
        </div>
        <label class="field color-field"><span>Основний колір</span>
          <span class="color-row"><input type="color" name="accent"><code id="accent-val"></code></span></label>
      </section>

      <p class="error" id="st-err" hidden></p>
      <div class="ed-foot"><button type="submit" class="btn primary" id="st-save">Зберегти налаштування</button></div>
    </form>

    ${isDemo ? '' : `
    <form class="editor" id="pw-form" novalidate>
      <section class="ed-sec">
        <h4>Змінити пароль адмінки</h4>
        <div class="row2">
          <label class="field"><span>Новий пароль</span><input type="password" name="p1" minlength="8" autocomplete="new-password"></label>
          <label class="field"><span>Ще раз</span><input type="password" name="p2" minlength="8" autocomplete="new-password"></label>
        </div>
        <button type="submit" class="btn">Змінити пароль</button>
      </section>
    </form>`}`;

  const form = $('#st', body);
  for (const k of ['site_name', 'tagline', 'city', 'about', 'phone', 'viber', 'telegram']) form[k].value = s[k] || '';
  form.accent.value = isHexColor(s.accent) ? s.accent : '#18181b';
  const accentVal = $('#accent-val', body);
  accentVal.textContent = form.accent.value;
  form.accent.addEventListener('input', () => {
    accentVal.textContent = form.accent.value;
    document.documentElement.style.setProperty('--accent', form.accent.value);
  });

  const drawLogo = () => {
    const u = safeUrl(logo);
    $('#logo-prev', body).innerHTML = u ? `<img src="${esc(u)}" alt="Лого">` : `<span class="muted small">Без лого: показується перша літера назви</span>`;
    $('#logo-del', body).hidden = !u;
  };
  drawLogo();
  $('#logo-input', body).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      logo = await store.uploadPhoto(file, { max: 400, type: 'image/png' });
      uploaded.push(logo);
      drawLogo();
    } catch (ex) {
      toast(ex.message, 'err');
    }
  });
  $('#logo-del', body).addEventListener('click', () => { logo = ''; drawLogo(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#st-err', body);
    err.hidden = true;
    const data = {
      site_name: form.site_name.value.trim(),
      tagline: form.tagline.value.trim(),
      city: form.city.value.trim(),
      about: form.about.value.trim(),
      phone: form.phone.value.trim(),
      viber: form.viber.value.trim(),
      telegram: form.telegram.value.trim().replace(/^@/, ''),
      accent: form.accent.value,
      logo_url: logo || '',
    };
    if (!data.site_name) { err.textContent = 'Вкажіть назву сайту.'; err.hidden = false; return; }
    const btn = $('#st-save', body);
    btn.disabled = true;
    try {
      await store.saveSettings(data);
      // прибираємо з сховища лого, які більше не використовуються
      const unused = [oldLogo, ...uploaded].filter((u) => u && u !== data.logo_url);
      await Promise.all(unused.map((u) => store.removePhoto(u).catch(() => {})));
      toast('Налаштування збережено');
      await ctx.reload();
      tabSettings(body);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
      btn.disabled = false;
    }
  });

  $('#pw-form', body)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.p1.value.length < 8) return toast('Пароль має бути щонайменше 8 символів', 'err');
    if (f.p1.value !== f.p2.value) return toast('Паролі не збігаються', 'err');
    try {
      await store.changePassword(f.p1.value);
      f.reset();
      toast('Пароль змінено');
    } catch (ex) {
      toast(ex.message, 'err');
    }
  });
}
