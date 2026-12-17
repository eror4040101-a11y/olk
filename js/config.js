// =====================================================================
//  Налаштування підключення. Інструкція — у README.md.
//
//  Поки SUPABASE_URL і SUPABASE_ANON_KEY порожні, сайт працює в
//  ДЕМО-режимі: дані зберігаються лише в цьому браузері, пароль адмінки — demo.
// =====================================================================

export const CONFIG = {
  // Supabase → Project Settings → API (Data API): Project URL
  SUPABASE_URL: '',

  // Supabase → Project Settings → API Keys: publishable key (або anon public).
  // НІКОЛИ не вставляйте сюди secret / service_role ключ!
  SUPABASE_ANON_KEY: '',

  // Email користувача-адміна, створеного в Supabase (Authentication → Users).
  // Власник вводить лише пароль, email підставляється звідси.
  ADMIN_EMAIL: '',

  // Скільки разів натиснути на лого, щоб відкрити вхід в адмінку.
  LOGO_TAPS: 5,
};
