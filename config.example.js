// Copy this file to config.js values only AFTER creating a Supabase project.
// The Supabase anon/publishable key is intended for browser use; NEVER put a service_role key here.
window.GADGETHOBE_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT.supabase.co",
  supabaseAnonKey: "YOUR_SUPABASE_PUBLISHABLE_KEY",
  // Optional: add your free Cloudflare Turnstile site key here after setting TURNSTILE_SECRET_KEY in Cloudflare Pages env vars.
  turnstileSiteKey: ""
};
