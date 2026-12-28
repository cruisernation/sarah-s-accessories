/* Storefront: loads products, filters, cart, WhatsApp ordering */
(function () {
  const { C, configured, getProducts, getSettings, money, esc, onSale, priceOf, waLink, socialUrl } = Common;
  const $ = (id) => document.getElementById(id);
  const KEY = "sarahs_cart_v1";

  let products = [];
  let settings = { ...C.DEFAULTS };
  let category = "All";
  let query = "";
  let cart = loadCart();

  function loadCart() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
  }
  function saveCart() {
    try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) { /* storage unavailable */ }
  }

  /* ---------- Rendering ---------- */
  function renderHero() {
    $("heroTitle").textContent = settings.hero_title;
    $("heroText").textContent = settings.hero_text;
    const pick = products.find((p) => p.featured && p.image_url) || products.find((p) => p.image_url);
    const v = $("heroVisual");
    if (pick) {
      v.style.backgroundImage = 'url("' + pick.image_url.replace(/"/g, "%22") + '")';
      v.classList.add("has-image");
    }
  }

  function renderSocials() {
    const ig = socialUrl("instagram", settings.instagram);
    const tt = socialUrl("tiktok", settings.tiktok);
    $("socials").innerHTML =
      (ig ? '<a href="' + esc(ig) + '" target="_blank" rel="noopener">Instagram</a>' : "") +
      (tt ? '<a href="' + esc(tt) + '" target="_blank" rel="noopener">TikTok</a>' : "");
  }

  function renderChips() {
    const cats = ["All", ...new Set(products.map((p) => (p.category || "").trim()).filter(Boolean))];
    if (cats.length <= 2) { $("chips").innerHTML = ""; return; }
    $("chips").innerHTML = cats.map((c) =>
      '<button type="button" class="chip" role="tab" data-cat="' + esc(c) + '" aria-selected="' + (c === category) + '">' + esc(c) + "</button>"
    ).join("");
  }

  function renderGrid() {
    const available = products.filter((p) => p.in_stock !== false).length;
    $("count").textContent = available + (available === 1 ? " piece available" : " pieces available");

    const list = products.filter((p) => {
      if (category !== "All" && (p.category || "").trim() !== category) return false;
      if (!query) return true;
      return (p.name + " " + (p.category || "") + " " + (p.description || "")).toLowerCase().includes(query);
    });

    $("empty").hidden = list.length > 0;
    $("grid").innerHTML = list.map((p) => {
      const sold = p.in_stock === false;
      const img = p.image_url
        ? '<img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '" loading="lazy">'
        : '<span class="ph">' + esc((p.name || "S").charAt(0)) + "</span>";
      const inCart = cart.some((i) => i.id === p.id);
      const sale = onSale(p, settings.sale_on);
      const price = sale
        ? '<p class="price"><s class="old-price">' + money(p.price) + "</s> " + money(p.sale_price) + "</p>"
        : '<p class="price">' + money(p.price) + "</p>";
      return (
        '<article class="card' + (sold ? " sold" : "") + '">' +
          '<div class="card-img">' + img + (sold ? '<span class="badge">Sold out</span>' : sale ? '<span class="badge">Sale</span>' : "") + "</div>" +
          "<h3>" + esc(p.name) + "</h3>" +
          (p.description ? '<p class="desc">' + esc(p.description) + "</p>" : "") +
          price +
          '<button type="button" class="add-btn' + (inCart ? " added" : "") + '" data-add="' + esc(p.id) + '"' + (sold ? " disabled" : "") + ">" +
            (sold ? "Sold out" : inCart ? "Added, add another" : "+ Add to cart") +
          "</button>" +
        "</article>"
      );
    }).join("");
  }

  /* ---------- Cart ---------- */
  function cartTotal() { return cart.reduce((s, i) => s + i.price * i.qty, 0); }
  function cartCount() { return cart.reduce((s, i) => s + i.qty, 0); }

  function orderMessage() {
    const lines = cart.map((i, n) => (n + 1) + ". " + i.name + " x" + i.qty + " - " + money(i.price * i.qty));
    return "Hello " + C.BRAND + ", I'd like to order:\n\n" + lines.join("\n") + "\n\nTotal: " + money(cartTotal()) + "\n\nPlease confirm availability and delivery.";
  }

  function renderCart() {
    const count = cartCount();
    $("cartCount").textContent = count;
    $("barCount").textContent = count;
    $("barTotal").textContent = money(cartTotal());
    $("cartTotal").textContent = money(cartTotal());
    $("cartBar").hidden = count === 0 || $("drawer").classList.contains("open");

    if (!cart.length) {
      $("cartItems").innerHTML = '<p class="cart-empty">Your cart is empty. Add a piece you love.</p>';
      $("orderBtn").classList.add("disabled");
      $("orderBtn").setAttribute("aria-disabled", "true");
      return;
    }
    $("orderBtn").classList.remove("disabled");
    $("orderBtn").removeAttribute("aria-disabled");
    $("orderBtn").href = waLink(settings.whatsapp, orderMessage());

    $("cartItems").innerHTML = cart.map((i) =>
      '<div class="line">' +
        '<span class="line-name">' + esc(i.name) + "</span>" +
        '<button type="button" class="remove" data-remove="' + esc(i.id) + '" aria-label="Remove ' + esc(i.name) + '">&times;</button>' +
        '<span class="line-price">' + money(i.price * i.qty) + "</span>" +
        '<span class="qty">' +
          '<button type="button" data-dec="' + esc(i.id) + '" aria-label="Decrease quantity">&minus;</button>' +
          "<span>" + i.qty + "</span>" +
          '<button type="button" data-inc="' + esc(i.id) + '" aria-label="Increase quantity">+</button>' +
        "</span>" +
      "</div>"
    ).join("");
  }

  function addToCart(id) {
    const p = products.find((x) => String(x.id) === String(id));
    if (!p || p.in_stock === false) return;
    const line = cart.find((i) => String(i.id) === String(id));
    if (line) line.qty += 1;
    else cart.push({ id: p.id, name: p.name, price: priceOf(p, settings.sale_on), qty: 1 });
    saveCart(); renderCart(); renderGrid();
  }

  function changeQty(id, delta) {
    const line = cart.find((i) => String(i.id) === String(id));
    if (!line) return;
    line.qty += delta;
    if (line.qty <= 0) cart = cart.filter((i) => i !== line);
    saveCart(); renderCart(); renderGrid();
  }

  function removeLine(id) {
    cart = cart.filter((i) => String(i.id) !== String(id));
    saveCart(); renderCart(); renderGrid();
  }

  // Drop items that were deleted or sold out, and refresh prices
  function reconcileCart() {
    cart = cart.map((i) => {
      const p = products.find((x) => String(x.id) === String(i.id));
      return p && p.in_stock !== false ? { ...i, name: p.name, price: priceOf(p, settings.sale_on) } : null;
    }).filter(Boolean);
    saveCart();
  }

  function openCart() {
    $("drawer").classList.add("open");
    $("drawer").setAttribute("aria-hidden", "false");
    $("overlay").hidden = false;
    renderCart();
  }
  function closeCart() {
    $("drawer").classList.remove("open");
    $("drawer").setAttribute("aria-hidden", "true");
    $("overlay").hidden = true;
    renderCart();
  }

  /* ---------- Events ---------- */
  $("grid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]");
    if (b) addToCart(b.dataset.add);
  });
  $("chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    category = b.dataset.cat;
    renderChips(); renderGrid();
  });
  $("search").addEventListener("input", (e) => {
    query = e.target.value.trim().toLowerCase();
    renderGrid();
  });
  $("cartItems").addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.inc) changeQty(t.dataset.inc, 1);
    else if (t.dataset.dec) changeQty(t.dataset.dec, -1);
    else if (t.dataset.remove) removeLine(t.dataset.remove);
  });
  $("cartBtn").addEventListener("click", openCart);
  $("cartBar").addEventListener("click", openCart);
  $("closeCart").addEventListener("click", closeCart);
  $("overlay").addEventListener("click", closeCart);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCart(); });

  $("orderBtn").addEventListener("click", (e) => {
    if (!cart.length) e.preventDefault();
  });

  $("requestBtn").addEventListener("click", () => {
    const text = $("requestText").value.trim();
    const msg = "Hello " + C.BRAND + ", I'm looking for: " + (text || "(please tell me what's available)");
    window.open(waLink(settings.whatsapp, msg), "_blank", "noopener");
  });

  /* ---------- Start ---------- */
  async function init() {
    $("grid").innerHTML = "";
    renderCart();
    try {
      [products, settings] = await Promise.all([getProducts(), getSettings()]);
    } catch (err) {
      console.error(err);
      $("count").textContent = "We couldn't load the collection. Please refresh the page.";
      settings = await getSettings().catch(() => settings);
    }
    if (!configured) console.info("Preview mode: showing sample items. Add your Supabase keys in js/config.js to go live.");
    reconcileCart();
    renderHero(); renderSocials(); renderChips(); renderGrid(); renderCart();
  }
  init();
})();
