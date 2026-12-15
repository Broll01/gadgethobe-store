// Serve the storefront shell for shareable product URLs (/product/<slug>).
// Needed because a branded 404.html makes Cloudflare Pages answer unmatched
// routes with 404 instead of applying the /product/* rewrite in _redirects.
// app.js reads the slug from location.pathname and renders the product page.
export async function onRequest(context) {
  const url = new URL(context.request.url);
  url.pathname = "/index.html";
  url.search = "";
  return context.env.ASSETS.fetch(url.toString(), { method: "GET" });
}
