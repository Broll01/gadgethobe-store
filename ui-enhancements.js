/* GadgetHobe UI Enhancements — lightweight, CSP-safe interactive layer.
   Works seamlessly alongside app.js without altering Supabase/cart/checkout logic. */
(function () {
  "use strict";

  // 1. Sticky header subtle elevation on scroll
  const header = document.querySelector(".site-header");
  if (header) {
    const onScroll = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 12);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // 2. Hero carousel (auto-rotate, pause on hover/focus, dots, arrows, touch swipe)
  const carousel = document.getElementById("heroCarousel");
  if (carousel) {
    const slides = Array.from(carousel.querySelectorAll(".hero-slide"));
    const dots = Array.from(carousel.querySelectorAll(".hero-dot"));
    const prevBtn = carousel.querySelector(".hero-arrow.prev");
    const nextBtn = carousel.querySelector(".hero-arrow.next");
    let current = 0;
    let timer = null;
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function goTo(index) {
      if (!slides.length) return;
      current = (index + slides.length) % slides.length;
      slides.forEach((s, i) => {
        const active = i === current;
        s.classList.toggle("is-active", active);
        s.setAttribute("aria-hidden", active ? "false" : "true");
      });
      dots.forEach((d, i) => {
        const active = i === current;
        d.classList.toggle("is-active", active);
        d.setAttribute("aria-selected", active ? "true" : "false");
      });
    }

    function startAuto() {
      if (reduceMotion || slides.length < 2) return;
      stopAuto();
      timer = window.setInterval(() => goTo(current + 1), 5500);
    }

    function stopAuto() {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    }

    if (prevBtn) prevBtn.addEventListener("click", () => { goTo(current - 1); startAuto(); });
    if (nextBtn) nextBtn.addEventListener("click", () => { goTo(current + 1); startAuto(); });
    dots.forEach((dot, idx) => {
      dot.addEventListener("click", () => { goTo(idx); startAuto(); });
    });

    carousel.addEventListener("mouseenter", stopAuto);
    carousel.addEventListener("mouseleave", startAuto);
    carousel.addEventListener("focusin", stopAuto);
    carousel.addEventListener("focusout", startAuto);

    // Touch swipe support
    let touchStartX = 0;
    carousel.addEventListener("touchstart", (e) => {
      touchStartX = e.changedTouches[0]?.clientX || 0;
    }, { passive: true });
    carousel.addEventListener("touchend", (e) => {
      const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
      if (Math.abs(dx) > 45) {
        goTo(dx < 0 ? current + 1 : current - 1);
        startAuto();
      }
    }, { passive: true });

    goTo(0);
    startAuto();
  }

  // 3. Quick category jump triggers (hero CTAs & promo cards)
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-jump-category]");
    if (!trigger) return;
    const cat = trigger.getAttribute("data-jump-category");
    if (!cat) return;
    e.preventDefault();
    const catBtn = document.querySelector(`#categoryBar button[data-category="${CSS.escape(cat)}"]`)
      || document.querySelector(`#categoryGrid button[data-category="${CSS.escape(cat)}"]`);
    if (catBtn) catBtn.click();
    const productsEl = document.getElementById("products");
    if (productsEl) productsEl.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // 4. Interactive Top Brands strip (syncs directly with #brandSelect in app.js)
  const brandStrip = document.getElementById("brandStrip");
  if (brandStrip) {
    brandStrip.addEventListener("click", (e) => {
      const pill = e.target.closest("[data-brand-pick]");
      if (!pill) return;
      const brand = pill.getAttribute("data-brand-pick");
      const brandSelect = document.getElementById("brandSelect");
      // First switch to All categories so brand filter covers full store
      const allBtn = document.querySelector('#categoryBar button[data-category="All"]');
      if (allBtn && !allBtn.classList.contains("active")) allBtn.click();

      if (brandSelect) {
        // Match case-insensitively in case live DB has slightly different casing
        const match = Array.from(brandSelect.options).find(
          (opt) => opt.value.toLowerCase() === brand.toLowerCase()
        );
        brandSelect.value = match ? match.value : "All";
        brandSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
      brandStrip.querySelectorAll(".brand-pill").forEach((b) => {
        b.classList.toggle("active", b === pill);
      });
      const productsEl = document.getElementById("products");
      if (productsEl) productsEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    // Clear active brand pill when Clear filters is clicked
    const clearBtn = document.getElementById("clearFilters");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        brandStrip.querySelectorAll(".brand-pill").forEach((b) => b.classList.remove("active"));
      });
    }
  }

  // 5. Coming Soon categories disclosure toggle
  const toggleBtn = document.getElementById("comingSoonToggle");
  const soonGrid = document.getElementById("comingSoonGrid");
  if (toggleBtn && soonGrid) {
    toggleBtn.addEventListener("click", () => {
      const expanded = toggleBtn.getAttribute("aria-expanded") === "true";
      toggleBtn.setAttribute("aria-expanded", expanded ? "false" : "true");
      soonGrid.hidden = expanded;
      toggleBtn.textContent = expanded ? "Show upcoming categories (9)" : "Hide upcoming categories";
    });
  }
})();

/* ==================== SECURITY: Anti-Bot Guards & Optional Turnstile ==================== */
(function () {
  "use strict";
  const COOLDOWN_MS = 60_000;

  function showSecurityToast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._secTimer);
    t._secTimer = setTimeout(() => t.classList.remove("show"), 3000);
  }

  // Capture-phase honeypot check & duplicate-order cooldown on checkout & review forms
  document.addEventListener("submit", (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    const isProtected = form.id === "checkoutForm" || form.id === "ppReviewForm";
    if (!isProtected) return;

    // 1. Honeypot trap: real humans never fill this hidden input
    const hp = form.querySelector('input[name="website"]');
    if (hp && hp.value.trim() !== "") {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }

    // 2. Rapid duplicate-order cooldown (prevents double-submit / spam floods)
    if (form.id === "checkoutForm") {
      try {
        const last = Number(localStorage.getItem("gh_last_order_ts") || 0);
        if (last && Date.now() - last < COOLDOWN_MS) {
          const waitSec = Math.ceil((COOLDOWN_MS - (Date.now() - last)) / 1000);
          e.preventDefault();
          e.stopImmediatePropagation();
          showSecurityToast(`Please wait ${waitSec}s before placing another order.`);
          return;
        }
        // Record timestamp only when form passes HTML5 validity
        if (form.checkValidity()) {
          localStorage.setItem("gh_last_order_ts", String(Date.now()));
        }
      } catch {}
    }
  }, true);

  // 3. Auto-load Cloudflare Turnstile if site key is configured in config.js
  const siteKey = (window.GADGETHOBE_CONFIG && window.GADGETHOBE_CONFIG.turnstileSiteKey || "").trim();
  const slot = document.getElementById("turnstileCheckout");
  if (siteKey && slot) {
    slot.hidden = false;
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    script.async = true;
    script.defer = true;
    const widget = document.createElement("div");
    widget.className = "cf-turnstile";
    widget.setAttribute("data-sitekey", siteKey);
    widget.setAttribute("data-theme", "light");
    slot.appendChild(widget);
    document.head.appendChild(script);
  }
})();

/* ==================== UPGRADE PACK: DARK MODE, CHIPS, COMPARE, LIST VIEW, WHATSAPP ORDER ==================== */
(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function toast(msg) {
    const t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._ut);
    t._ut = setTimeout(() => t.classList.remove("show"), 2300);
  }

  // 1. Light / Dark Mode Toggle
  const themeBtn = $("#themeToggle");
  const rootEl = document.documentElement;
  function applyTheme(mode) {
    rootEl.setAttribute("data-theme", mode);
    if (themeBtn) {
      themeBtn.textContent = mode === "dark" ? "☀️" : "🌙";
      themeBtn.setAttribute("aria-label", mode === "dark" ? "Switch to light mode" : "Switch to dark mode");
    }
    try { localStorage.setItem("gh_theme", mode); } catch {}
  }
  const savedTheme = (() => { try { return localStorage.getItem("gh_theme"); } catch { return null; } })();
  const initialTheme = savedTheme || (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(initialTheme);
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      applyTheme(rootEl.getAttribute("data-theme") === "dark" ? "light" : "dark");
    });
  }

  // 2. Grid / List View Switcher
  const productGrid = $("#productGrid");
  const viewBtns = $$(".view-btn");
  function applyView(view) {
    if (!productGrid) return;
    productGrid.classList.toggle("view-list", view === "list");
    viewBtns.forEach((b) => {
      const active = b.getAttribute("data-view") === view;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    try { localStorage.setItem("gh_view", view); } catch {}
  }
  const savedView = (() => { try { return localStorage.getItem("gh_view") || "grid"; } catch { return "grid"; } })();
  applyView(savedView);
  viewBtns.forEach((b) => b.addEventListener("click", () => applyView(b.getAttribute("data-view"))));

  // 3. Quick Price Filter Chips (works live alongside app.js filters)
  let priceMin = 0, priceMax = 999999;
  function parsePrice(card) {
    const el = card.querySelector(".price");
    if (!el) return 0;
    const digits = el.textContent.replace(/[^\d]/g, "");
    return Number(digits) || 0;
  }
  function applyPriceFilter() {
    if (!productGrid) return;
    const cards = $$("#productGrid .product-card");
    let visible = 0;
    cards.forEach((card) => {
      const price = parsePrice(card);
      const show = price >= priceMin && price <= priceMax;
      card.classList.toggle("is-price-hidden", !show);
      if (show) visible++;
    });
    if (cards.length > 0 && (priceMin > 0 || priceMax < 999999)) {
      const rc = $("#resultCount");
      if (rc) rc.textContent = `${visible} of ${cards.length} in price range`;
    }
  }
  const priceChips = $("#priceChips");
  if (priceChips) {
    priceChips.addEventListener("click", (e) => {
      const chip = e.target.closest(".price-chip");
      if (!chip) return;
      priceMin = Number(chip.getAttribute("data-price-min")) || 0;
      priceMax = Number(chip.getAttribute("data-price-max")) || 999999;
      priceChips.querySelectorAll(".price-chip").forEach((c) => c.classList.toggle("active", c === chip));
      applyPriceFilter();
    });
  }
  const clearFilters = $("#clearFilters");
  if (clearFilters) {
    clearFilters.addEventListener("click", () => {
      priceMin = 0; priceMax = 999999;
      $$("#priceChips .price-chip").forEach((c, i) => c.classList.toggle("active", i === 0));
      applyPriceFilter();
    });
  }

  // 4. Add-to-Cart Micro-Interaction + Cart Badge Bounce
  document.addEventListener("click", (e) => {
    const addBtn = e.target.closest(".add-button");
    if (addBtn && !addBtn.disabled) {
      if (!addBtn.dataset.origLabel) addBtn.dataset.origLabel = addBtn.textContent.trim();
      addBtn.classList.add("is-added");
      addBtn.textContent = "✓ Added";
      const cartBtn = $("#cartOpen");
      if (cartBtn) {
        cartBtn.classList.remove("cart-bump");
        void cartBtn.offsetWidth;
        cartBtn.classList.add("cart-bump");
      }
      clearTimeout(addBtn._addTimer);
      addBtn._addTimer = setTimeout(() => {
        addBtn.classList.remove("is-added");
        addBtn.textContent = addBtn.dataset.origLabel || "+ Add";
      }, 1200);
    }
  });

  // 5. 1-Click WhatsApp Order Button inside Cart Drawer
  const waOrderBtn = $("#cartWaOrder");
  if (waOrderBtn) {
    waOrderBtn.addEventListener("click", () => {
      const lines = $$("#cartItems .cart-line");
      if (!lines.length) {
        toast("Add at least 1 gadget to your cart first.");
        return;
      }
      const itemText = lines.map((line, i) => {
        const title = (line.querySelector("b")?.textContent || "Item").trim();
        const price = (line.querySelector("small")?.textContent || "").trim();
        const qtySpan = line.querySelector(".qty-controls span");
        const qty = qtySpan ? qtySpan.textContent.trim() : "1";
        return `${i + 1}. ${title} (x${qty}) — ${price}`;
      }).join("\n");
      const areaEl = $("#cartArea");
      const areaLabel = areaEl && areaEl.value === "outside" ? "Outside Dhaka (৳100)" : "Inside Dhaka (৳60)";
      const total = ($("#cartGrand")?.textContent || "").trim();
      const msg = `Hello Gadgethobe! I want to order:\n\n${itemText}\n\nDelivery: ${areaLabel}\nTotal (COD): ${total}`;
      window.open(`https://wa.me/8801948807716?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
    });
  }

  // 6. Side-by-Side Product Compare Tray & Modal (works with any dynamically rendered card!)
  const MAX_COMPARE = 3;
  let compareList = [];
  const tray = $("#compareTray");
  const trayText = $("#compareTrayText");
  const compareDialog = $("#compareDialog");
  const compareBody = $("#compareBody");

  function extractProductFromCard(card) {
    const id = card.getAttribute("data-id") || card.getAttribute("data-pid") || (card.querySelector("h3")?.textContent || "").trim();
    const name = (card.querySelector("h3")?.textContent || "Product").trim();
    const brand = (card.querySelector(".product-brand")?.textContent || "—").trim() || "—";
    const category = (card.querySelector(".product-category")?.textContent || "Gadget").trim();
    const price = (card.querySelector(".price")?.textContent || "—").trim();
    const stock = (card.querySelector(".stock-line")?.textContent || "Check stock").trim();
    const desc = (card.querySelector(".product-desc")?.textContent || "—").trim() || "—";
    const img = card.querySelector(".product-image img")?.getAttribute("src") || "";
    return { id, name, brand, category, price, stock, desc, img };
  }

  function syncCompareUI() {
    if (tray && trayText) {
      tray.hidden = compareList.length === 0;
      trayText.textContent = `Compare (${compareList.length}/${MAX_COMPARE})`;
    }
    $$(".compare-btn").forEach((btn) => {
      const card = btn.closest(".product-card");
      if (!card) return;
      const pid = extractProductFromCard(card).id;
      const inList = compareList.some((p) => p.id === pid);
      btn.classList.toggle("active", inList);
      btn.textContent = inList ? "✓ Added" : "⇄ Compare";
    });
  }

  function injectCompareButtons() {
    $$("#productGrid .product-card, #featuredGrid .product-card, #relatedGrid .product-card").forEach((card) => {
      const imgBox = card.querySelector(".product-image");
      if (!imgBox || imgBox.querySelector(".compare-btn")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "compare-btn";
      btn.textContent = "⇄ Compare";
      btn.setAttribute("aria-label", "Toggle product comparison");
      imgBox.appendChild(btn);
    });
    syncCompareUI();
  }

  document.addEventListener("click", (e) => {
    const cmpBtn = e.target.closest(".compare-btn");
    if (!cmpBtn) return;
    e.preventDefault();
    e.stopPropagation();
    const card = cmpBtn.closest(".product-card");
    if (!card) return;
    const item = extractProductFromCard(card);
    const idx = compareList.findIndex((p) => p.id === item.id);
    if (idx >= 0) {
      compareList.splice(idx, 1);
      toast("Removed from compare.");
    } else {
      if (compareList.length >= MAX_COMPARE) {
        toast(`You can compare up to ${MAX_COMPARE} products at once.`);
        return;
      }
      compareList.push(item);
      toast(`Added to compare (${compareList.length}/${MAX_COMPARE}).`);
    }
    syncCompareUI();
  }, true);

  function renderCompareModal() {
    if (!compareBody) return;
    if (!compareList.length) {
      compareBody.innerHTML = '<p class="empty-state">Select 2–3 gadgets using the Compare button on any product card.</p>';
      return;
    }
    const cols = compareList.map((p) =>
      `<td><div class="compare-col-head">${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.name)}">` : ""}${esc(p.name)}</div><button type="button" class="compare-remove" data-cmp-rm="${esc(p.id)}">Remove</button></td>`
    ).join("");
    const row = (label, fn) => `<tr><th>${label}</th>${compareList.map((p) => `<td>${fn(p)}</td>`).join("")}</tr>`;
    compareBody.innerHTML = `
      <table class="compare-table">
        <thead><tr><th>Product</th>${cols}</tr></thead>
        <tbody>
          ${row("Price", (p) => `<b>${esc(p.price)}</b>`)}
          ${row("Brand", (p) => esc(p.brand))}
          ${row("Category", (p) => esc(p.category))}
          ${row("Availability", (p) => esc(p.stock))}
          ${row("Overview", (p) => esc(p.desc))}
        </tbody>
      </table>`;
  }

  const cmpOpen = $("#compareOpenBtn");
  const cmpClear = $("#compareClearBtn");
  const cmpClose = $("#compareCloseBtn");
  if (cmpOpen && compareDialog) {
    cmpOpen.addEventListener("click", () => {
      if (compareList.length < 2) {
        toast("Pick at least 2 products to compare.");
        return;
      }
      renderCompareModal();
      compareDialog.showModal();
    });
  }
  if (cmpClose && compareDialog) cmpClose.addEventListener("click", () => compareDialog.close());
  if (cmpClear) cmpClear.addEventListener("click", () => { compareList = []; syncCompareUI(); });
  if (compareBody) {
    compareBody.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-cmp-rm]");
      if (!rm) return;
      compareList = compareList.filter((p) => p.id !== rm.getAttribute("data-cmp-rm"));
      syncCompareUI();
      if (compareList.length === 0 && compareDialog) compareDialog.close();
      else renderCompareModal();
    });
  }

  // Observe product grid so newly rendered cards get Compare buttons + respect active price filter
  if (productGrid && window.MutationObserver) {
    let obsTimer;
    const obs = new MutationObserver(() => {
      clearTimeout(obsTimer);
      obsTimer = setTimeout(() => {
        injectCompareButtons();
        applyPriceFilter();
      }, 40);
    });
    obs.observe(productGrid, { childList: true });
  }
  injectCompareButtons();
})();
