/* Shared helpers used by both the store and the admin page */
(function () {
  const C = window.APP_CONFIG;
  C.BUCKET = (C.BUCKET || "product-images").trim();
  C.DEFAULTS = C.DEFAULTS || {};
  C.BRAND = C.BRAND || "Sarah S Accessories Maison";
  C.CURRENCY = C.CURRENCY || "₦";
  const configured = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY);
  const sb = configured && window.supabase
    ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY)
    : null;

  // Sample items shown until Supabase is connected, so you can preview the design
  const DEMO = [
    { id: "d1", name: "Gold Pearl Drop Earrings", price: 8500, category: "Jewellery", description: "Freshwater pearl, gold-plated hook.", image_url: "", in_stock: true, featured: true },
    { id: "d2", name: "Rose Gold Chain Bracelet", price: 6500, category: "Jewellery", description: "Fine link chain with a lobster clasp.", image_url: "", in_stock: true },
    { id: "d3", name: "Noir Leather Mini Bag", price: 18000, category: "Bags", description: "Structured mini bag with a gold chain strap.", image_url: "", in_stock: true },
    { id: "d4", name: "Blush Silk Scarf", price: 7000, category: "Scarves", description: "Soft satin finish, 90cm square.", image_url: "", in_stock: true },
    { id: "d5", name: "Classic Gold Watch", price: 25000, category: "Watches", description: "Stainless steel, water resistant.", image_url: "", in_stock: false },
    { id: "d6", name: "Heart Charm Necklace", price: 9500, category: "Jewellery", description: "Dainty heart pendant on an 18 inch chain.", image_url: "", in_stock: true }
  ];

  async function getProducts() {
    if (!sb) return DEMO;
    const { data, error } = await sb.from("products").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  }

  async function getSettings() {
    if (!sb) return { ...C.DEFAULTS };
    const { data } = await sb.from("settings").select("*").eq("id", 1).maybeSingle();
    const clean = Object.fromEntries(Object.entries(data || {}).filter(([, v]) => v !== null && v !== ""));
    return { ...C.DEFAULTS, ...clean };
  }

  function money(n) {
    return C.CURRENCY + Number(n || 0).toLocaleString("en-NG");
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // A sale applies only when the sale switch is on and the sale price is lower
  function onSale(p, saleOn) {
    const sale = Number(p.sale_price);
    return !!saleOn && sale > 0 && sale < Number(p.price);
  }

  function priceOf(p, saleOn) {
    return Number(onSale(p, saleOn) ? p.sale_price : p.price);
  }

  // 0706... -> 234706...
  function waNumber(raw) {
    let d = String(raw || "").replace(/\D/g, "");
    if (d.startsWith("0")) d = "234" + d.slice(1);
    return d;
  }

  function waLink(number, text) {
    return "https://wa.me/" + waNumber(number) + "?text=" + encodeURIComponent(text);
  }

  // Accepts a full link, @handle or plain handle
  function socialUrl(kind, val) {
    val = String(val || "").trim();
    if (!val) return "";
    if (/^https?:\/\//i.test(val)) return val;
    const h = val.replace(/^@/, "");
    return kind === "tiktok" ? "https://www.tiktok.com/@" + h : "https://www.instagram.com/" + h;
  }

  window.Common = { C, configured, sb, getProducts, getSettings, money, esc, onSale, priceOf, waNumber, waLink, socialUrl };
})();
