// =====================================================================
//  Налаштування підключення. Інструкція — у README.md.
//
//  Поки SUPABASE_URL і SUPABASE_ANON_KEY порожні, сайт працює в
//  ДЕМО-режимі: дані зберігаються лише в цьому браузері, пароль адмінки — demo.
// =====================================================================

export const CONFIG = {
  // Supabase → Project Settings → API (Data API): Project URL
  SUPABASE_URL: 'https://mtwisnsokhlkgulxxkwq.supabase.co',

  // Supabase → Project Settings → API Keys: publishable key (або anon public).
  // НІКОЛИ не вставляйте сюди secret / service_role ключ!
  SUPABASE_ANON_KEY: 'sb_publishable_mHSU0qlfrcaodJ-DCfKf2w__XwKrRBc',

  // Email користувача-адміна, створеного в Supabase (Authentication → Users).
  // Власник вводить лише пароль, email підставляється звідси.
  ADMIN_EMAIL: 'eror4040101@gmail.com',

  // Скільки разів натиснути на лого, щоб відкрити вхід в адмінку.
  LOGO_TAPS: 5,

  // Преміум-головна «сайт-історія» (ключ, двері, прогулянка квартирою).
  // false — звичайна головна з банером.
  STORY: true,
};
