// Робота з даними. Два варіанти з однаковими функціями:
//  - remote: Supabase (справжній сайт);
//  - local:  localStorage (демо-режим, коли база ще не підключена).

import { CONFIG } from './config.js?v=18';
import { DEMO_SETTINGS, DEMO_APARTMENTS } from './demo-data.js?v=18';
import { resizeImage, blobToDataURL, uid } from './utils.js?v=18';

export const isDemo = !(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);

export const DEFAULT_SETTINGS = {
  site_name: 'Подобова оренда',
  tagline: 'Затишні квартири подобово',
  city: '',
  phone: '',
  telegram: '',
  viber: '',
  about: '',
  logo_url: '',
  accent: '#18181b',
};
const SETTINGS_FIELDS = Object.keys(DEFAULT_SETTINGS);

const APT_DEFAULTS = {
  title: '',
  district: '',
  address: '',
  price: 0,
  rooms: 1,
  guests: 2,
  floor: null,
  area: null,
  description: '',
  amenities: [],
  photos: [],
  published: true,
  sort: 0,
  min_nights: 1,
};
const APT_FIELDS = Object.keys(APT_DEFAULTS);

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));

export const normApt = (a = {}) => ({
  ...APT_DEFAULTS,
  ...a,
  price: Number(a.price) || 0,
  rooms: a.rooms == null ? 1 : Number(a.rooms),
  guests: Number(a.guests) || 2,
  min_nights: Math.max(1, Number(a.min_nights) || 1),
  amenities: Array.isArray(a.amenities) ? a.amenities : [],
  photos: Array.isArray(a.photos) ? a.photos : [],
});

const bySort = (a, b) => a.sort - b.sort || String(b.created_at || '').localeCompare(String(a.created_at || ''));

// =====================================================================
//  ДЕМО: localStorage
// =====================================================================
const K = { settings: 'olk.settings', apts: 'olk.apartments', bookings: 'olk.bookings', admin: 'olk.admin' };

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error("Пам'ять браузера заповнена (демо-режим). Видаліть кілька фото або підключіть базу.");
  }
}
function localApts() {
  let list = read(K.apts, null);
  if (!list) {
    list = DEMO_APARTMENTS.map((a) => ({ ...a }));
    write(K.apts, list);
  }
  return list.map(normApt);
}

const local = {
  async getSettings() {
    return { ...DEFAULT_SETTINGS, ...read(K.settings, DEMO_SETTINGS) };
  },
  async saveSettings(s) {
    write(K.settings, pick(s, SETTINGS_FIELDS));
  },
  async listApartments({ all = false } = {}) {
    return localApts().filter((a) => all || a.published).sort(bySort);
  },
  async getApartment(id) {
    const a = localApts().find((x) => x.id === id);
    return a && (a.published || sessionStorage.getItem(K.admin)) ? a : null;
  },
  async saveApartment(a) {
    const list = localApts();
    const row = pick(normApt(a), APT_FIELDS);
    if (a.id) {
      const i = list.findIndex((x) => x.id === a.id);
      if (i < 0) throw new Error('Квартиру не знайдено');
      list[i] = { ...list[i], ...row };
      write(K.apts, list);
      return list[i];
    }
    const created = { ...row, id: uid(), sort: list.length, created_at: new Date().toISOString() };
    list.push(created);
    write(K.apts, list);
    return created;
  },
  async deleteApartment(id) {
    write(K.apts, localApts().filter((x) => x.id !== id));
  },
  async reorder(ids) {
    const list = localApts();
    ids.forEach((id, i) => {
      const a = list.find((x) => x.id === id);
      if (a) a.sort = i;
    });
    write(K.apts, list);
  },
  async uploadPhoto(file, { max = 1000, type = 'image/jpeg' } = {}) {
    return blobToDataURL(await resizeImage(file, max, 0.7, type));
  },
  async removePhoto() {},
  async createBooking(b) {
    const list = read(K.bookings, []);
    list.unshift({ ...b, id: uid(), status: 'new', created_at: new Date().toISOString() });
    write(K.bookings, list);
  },
  async listBookings() {
    return read(K.bookings, []);
  },
  async updateBooking(id, patch) {
    write(K.bookings, read(K.bookings, []).map((x) => (x.id === id ? { ...x, ...patch } : x)));
  },
  async deleteBooking(id) {
    write(K.bookings, read(K.bookings, []).filter((x) => x.id !== id));
  },
  async signIn(password) {
    if (password !== 'demo') throw new Error('Невірний пароль');
    sessionStorage.setItem(K.admin, '1');
  },
  async signOut() {
    sessionStorage.removeItem(K.admin);
  },
  async isAdmin() {
    return !!sessionStorage.getItem(K.admin);
  },
  async changePassword() {
    throw new Error('У демо-режимі пароль змінити не можна');
  },
};

// =====================================================================
//  SUPABASE
// =====================================================================
const BUCKET = 'photos';
let client;
async function sb() {
  if (!client) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    client = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  }
  return client;
}
function ok({ data, error }) {
  if (error) throw new Error(error.message || 'Помилка бази даних');
  return data;
}
function storagePath(url) {
  const part = String(url).split(`/storage/v1/object/public/${BUCKET}/`)[1];
  return part ? decodeURIComponent(part.split('?')[0]) : null;
}

const remote = {
  async getSettings() {
    const c = await sb();
    const row = ok(await c.from('settings').select('*').eq('id', 1).maybeSingle());
    return { ...DEFAULT_SETTINGS, ...(row || {}) };
  },
  async saveSettings(s) {
    const c = await sb();
    ok(await c.from('settings').update({ ...pick(s, SETTINGS_FIELDS), updated_at: new Date().toISOString() }).eq('id', 1));
  },
  async listApartments({ all = false } = {}) {
    const c = await sb();
    let q = c.from('apartments').select('*').order('sort').order('created_at', { ascending: false });
    if (!all) q = q.eq('published', true);
    return ok(await q).map(normApt);
  },
  async getApartment(id) {
    const c = await sb();
    const row = ok(await c.from('apartments').select('*').eq('id', id).maybeSingle());
    return row ? normApt(row) : null;
  },
  async saveApartment(a) {
    const c = await sb();
    const save = async (row) => {
      if (a.id) return c.from('apartments').update(row).eq('id', a.id).select().single();
      const { count } = await c.from('apartments').select('id', { count: 'exact', head: true });
      return c.from('apartments').insert({ ...row, sort: count || 0 }).select().single();
    };
    const row = pick(normApt(a), APT_FIELDS);
    let res = await save(row);
    // База ще без колонки min_nights (див. README): зберігаємо без неї.
    if (res.error && /min_nights/.test(res.error.message)) {
      const { min_nights, ...rest } = row;
      res = await save(rest);
    }
    return normApt(ok(res));
  },
  async deleteApartment(id) {
    const c = await sb();
    const apt = await remote.getApartment(id);
    ok(await c.from('apartments').delete().eq('id', id));
    const paths = (apt?.photos || []).map(storagePath).filter(Boolean);
    if (paths.length) await c.storage.from(BUCKET).remove(paths);
  },
  async reorder(ids) {
    const c = await sb();
    await Promise.all(ids.map(async (id, i) => ok(await c.from('apartments').update({ sort: i }).eq('id', id))));
  },
  async uploadPhoto(file, { max = 1600, type = 'image/jpeg' } = {}) {
    const c = await sb();
    const blob = await resizeImage(file, max, 0.82, type);
    const path = `${uid()}.${type === 'image/png' ? 'png' : 'jpg'}`;
    ok(await c.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: '31536000' }));
    return c.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  },
  async removePhoto(url) {
    const path = storagePath(url);
    if (!path) return;
    const c = await sb();
    await c.storage.from(BUCKET).remove([path]);
  },
  async createBooking(b) {
    const c = await sb();
    ok(await c.from('bookings').insert(b));
  },
  async listBookings() {
    const c = await sb();
    return ok(await c.from('bookings').select('*').order('created_at', { ascending: false }));
  },
  async updateBooking(id, patch) {
    const c = await sb();
    ok(await c.from('bookings').update(patch).eq('id', id));
  },
  async deleteBooking(id) {
    const c = await sb();
    ok(await c.from('bookings').delete().eq('id', id));
  },
  async signIn(password) {
    if (!CONFIG.ADMIN_EMAIL) throw new Error('У js/config.js не вказано ADMIN_EMAIL');
    const c = await sb();
    const { error } = await c.auth.signInWithPassword({ email: CONFIG.ADMIN_EMAIL, password });
    if (error) throw new Error(/rate|many/i.test(error.message) ? 'Забагато спроб, зачекайте хвилину' : 'Невірний пароль');
    if (!(await remote.isAdmin())) {
      await c.auth.signOut();
      throw new Error('Цей користувач не має прав адміністратора (див. README, крок 4)');
    }
  },
  async signOut() {
    const c = await sb();
    await c.auth.signOut();
  },
  async isAdmin() {
    const c = await sb();
    const { data } = await c.auth.getSession();
    if (!data?.session) return false;
    const { data: yes, error } = await c.rpc('is_admin');
    return !error && yes === true;
  },
  async changePassword(password) {
    const c = await sb();
    ok(await c.auth.updateUser({ password }));
  },
};

export const store = isDemo ? local : remote;
