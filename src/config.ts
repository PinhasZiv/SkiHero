// ============================================================================
//  The only settings to fill in inside the app itself.
//
//  All three values are safe to publish. They already ship to every browser
//  that opens the app, and every table in the database is protected by Row Level
//  Security - the key alone grants access to nothing. Never put the
//  service_role key here.
//
//  Where to find them: the URL and the key in Supabase -> Project Settings ->
//  Data API; the notification key made once inside the project by the setup-keys function (see SETUP.md).
// ============================================================================

/**
 * Project URL - just the base address, no path at the end.
 * e.g. https://abcdefghijklmnop.supabase.co
 *
 * Supabase's Data API page shows two similar lines: "Project URL" above, and
 * "REST API URL" right below it, which already ends in /rest/v1/. Copy only
 * the first line - supabase-js appends its own paths, and a base URL that
 * already carries one breaks both sign-in and every database call.
 */
export const SUPABASE_URL = 'https://qskcwqknqwswqfnbmbxf.supabase.co'

/** The public (anon / publishable) key. Starts with eyJ or sb_publishable_ */
export const SUPABASE_ANON_KEY = 'sb_publishable_UasoX0Oftpo4lsUrOxY4ZA_o8yYMxwy'

/**
 * The public notification key (VAPID), made once inside the project by the setup-keys function. Its private
 * half lives on the server, not in code. Changing this key invalidates every
 * existing push subscription.
 */
export const VAPID_PUBLIC_KEY = 'BNdcAGXLPB5IN1fRpUKLqq2StkX0cCfOgf2Gtudx98VjFvqDk48F3radrNnE5RwVz8RPpdS0o8e3pq70Ne9QERU'

/** Stays false until the URL and the key above are filled in. */
export const isConfigured =
  !SUPABASE_URL.startsWith('PASTE_') && !SUPABASE_ANON_KEY.startsWith('PASTE_')
