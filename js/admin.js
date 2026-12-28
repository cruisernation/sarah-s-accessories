/* Admin: sign in, manage items, store settings */
(function () {
  const { C, sb, configured, esc, money, getProducts, getSettings } = Common;
  const $ = (id) => document.getElementById(id);

  function toast(msg, bad) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast show" + (bad ? " bad" : "");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.className = "toast"; }, 3200);
  }

  if (!configured || !sb) {
    $("setupNotice").hidden = false;
    return;
  }

  let items = [];
  let editing = null;
  let signedIn = null;

  /* ---------- Auth ---------- */
  function showView(on) {
    if (signedIn === on) return;
    signedIn = on;
    $("loginView").hidden = on;
    $("dashView").hidden = !on;
    if (on) loadAll();
  }

  async function init() {
    const { data } = await sb.auth.getSession();
    showView(!!data.session);
    sb.auth.onAuthStateChange((_event, session) => showView(!!session));
  }

  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("loginErr").textContent = "";
    const { error } = await sb.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });
    if (error) $("loginErr").textContent = error.message;
  });

  $("logoutBtn").addEventListener("click", () => sb.auth.signOut());

  /* ---------- Tabs ---------- */
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => {
        t.classList.toggle("active", t === tab);
        t.setAttribute("aria-selected", t === tab);
      });
      $("productsPanel").hidden = tab.dataset.tab !== "productsPanel";
      $("settingsPanel").hidden = tab.dataset.tab !== "settingsPanel";
    });
  });

  /* ---------- Load data ---------- */
  async function loadAll() {
    try {
      items = await getProducts();
      renderList();
      const s = await getSettings();
      $("sSaleOn").checked = !!s.sale_on;
      $("sWhatsapp").value = s.whatsapp || "";
      $("sInstagram").value = s.instagram || "";
      $("sTiktok").value = s.tiktok || "";
      $("sHeroTitle").value = s.hero_title || "";
      $("sHeroText").value = s.hero_text || "";
    } catch (err) {
      toast("Could not load data: " + err.message, true);
    }
  }

  function renderList() {
    $("itemCount").textContent = "(" + items.length + ")";
    $("catList").innerHTML = [...new Set(items.map((i) => (i.category || "").trim()).filter(Boolean))]
      .map((c) => '<option value="' + esc(c) + '">').join("");

    if (!items.length) {
      $("itemList").innerHTML = '<div class="empty-list">No items yet. Add your first piece above.</div>';
      return;
    }
    $("itemList").innerHTML = items.map((p) => {
      const thumb = p.image_url
        ? '<img src="' + esc(p.image_url) + '" alt="">'
        : esc((p.name || "S").charAt(0));
      return (
        '<div class="row">' +
          '<div class="thumb">' + thumb + "</div>" +
          '<div class="row-main">' +
            "<strong>" + esc(p.name) + "</strong>" +
            "<span>" + money(p.price) + (p.sale_price ? " · Sale price " + money(p.sale_price) : "") + (p.category ? " · " + esc(p.category) : "") + "</span>" +
            '<div class="tags">' +
              (p.in_stock === false ? '<span class="tag out">Sold out</span>' : '<span class="tag ok">In stock</span>') +
              (p.featured ? '<span class="tag star">Featured</span>' : "") +
            "</div>" +
          "</div>" +
          '<div class="row-actions">' +
            '<button class="btn ghost small" data-act="edit" data-id="' + esc(p.id) + '">Edit</button>' +
            '<button class="btn ghost small" data-act="stock" data-id="' + esc(p.id) + '">' + (p.in_stock === false ? "Mark in stock" : "Mark sold out") + "</button>" +
            '<button class="btn danger small" data-act="delete" data-id="' + esc(p.id) + '">Delete</button>' +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  /* ---------- Images ---------- */
  function resizeImage(file, max) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((blob) => { URL.revokeObjectURL(url); resolve(blob || file); }, "image/jpeg", 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }

  async function uploadImage(file) {
    const blob = await resizeImage(file, 1200);
    const path = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
    const { error } = await sb.storage.from(C.BUCKET).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) throw error;
    return sb.storage.from(C.BUCKET).getPublicUrl(path).data.publicUrl;
  }

  function removeImage(url) {
    const marker = "/" + C.BUCKET + "/";
    const i = url.indexOf(marker);
    if (i === -1) return;
    sb.storage.from(C.BUCKET).remove([decodeURIComponent(url.slice(i + marker.length))]).catch(() => {});
  }

  $("image").addEventListener("change", () => {
    const f = $("image").files[0];
    if (!f) { showPreview(editing && editing.image_url); return; }
    showPreview(URL.createObjectURL(f));
  });

  function showPreview(src) {
    $("preview").hidden = !src;
    if (src) $("previewImg").src = src;
  }

  /* ---------- Item form ---------- */
  function resetForm() {
    editing = null;
    $("productForm").reset();
    $("inStock").checked = true;
    $("formTitle").textContent = "Add a new item";
    $("saveBtn").textContent = "Add item";
    $("cancelEdit").hidden = true;
    $("imageHint").textContent = "Choose a clear photo. It is resized automatically before upload.";
    showPreview("");
  }

  function startEdit(p) {
    editing = p;
    $("name").value = p.name || "";
    $("price").value = p.price != null ? p.price : "";
    $("salePrice").value = p.sale_price != null ? p.sale_price : "";
    $("category").value = p.category || "";
    $("description").value = p.description || "";
    $("inStock").checked = p.in_stock !== false;
    $("featured").checked = !!p.featured;
    $("image").value = "";
    $("formTitle").textContent = "Edit item";
    $("saveBtn").textContent = "Save changes";
    $("cancelEdit").hidden = false;
    $("imageHint").textContent = "Leave empty to keep the current photo, or choose a new one to replace it.";
    showPreview(p.image_url);
    $("productForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("cancelEdit").addEventListener("click", resetForm);

  $("productForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("saveBtn");
    const wasEditing = !!editing;
    const salePrice = $("salePrice").value ? Number($("salePrice").value) : null;
    if (salePrice !== null && salePrice >= Number($("price").value)) {
      toast("Sale price must be lower than the price", true);
      return;
    }
    btn.disabled = true;
    btn.textContent = "Saving...";
    try {
      const file = $("image").files[0];
      let image_url = editing ? editing.image_url : null;
      const oldImage = editing ? editing.image_url : null;
      if (file) image_url = await uploadImage(file);

      const row = {
        name: $("name").value.trim(),
        price: Number($("price").value),
        sale_price: salePrice,
        category: $("category").value.trim() || null,
        description: $("description").value.trim() || null,
        image_url,
        in_stock: $("inStock").checked,
        featured: $("featured").checked
      };

      if (wasEditing) {
        const { error } = await sb.from("products").update(row).eq("id", editing.id);
        if (error) throw error;
        if (file && oldImage) removeImage(oldImage);
      } else {
        const { error } = await sb.from("products").insert(row);
        if (error) throw error;
      }
      toast(wasEditing ? "Changes saved" : "Item added");
      resetForm();
      await loadAll();
    } catch (err) {
      toast(err.message || "Something went wrong", true);
      btn.textContent = wasEditing ? "Save changes" : "Add item";
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- List actions ---------- */
  $("itemList").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const p = items.find((x) => String(x.id) === b.dataset.id);
    if (!p) return;

    if (b.dataset.act === "edit") return startEdit(p);

    try {
      if (b.dataset.act === "stock") {
        const { error } = await sb.from("products").update({ in_stock: p.in_stock === false }).eq("id", p.id);
        if (error) throw error;
        toast(p.in_stock === false ? "Marked in stock" : "Marked sold out");
      } else if (b.dataset.act === "delete") {
        if (!confirm('Delete "' + p.name + '"? This cannot be undone.')) return;
        const { error } = await sb.from("products").delete().eq("id", p.id);
        if (error) throw error;
        if (p.image_url) removeImage(p.image_url);
        if (editing && editing.id === p.id) resetForm();
        toast("Item deleted");
      }
      await loadAll();
    } catch (err) {
      toast(err.message || "Something went wrong", true);
    }
  });

  /* ---------- Settings ---------- */
  $("settingsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("saveSettings");
    btn.disabled = true;
    const { error } = await sb.from("settings").upsert({
      id: 1,
      sale_on: $("sSaleOn").checked,
      whatsapp: $("sWhatsapp").value.trim() || null,
      instagram: $("sInstagram").value.trim() || null,
      tiktok: $("sTiktok").value.trim() || null,
      hero_title: $("sHeroTitle").value.trim() || null,
      hero_text: $("sHeroText").value.trim() || null
    });
    btn.disabled = false;
    if (error) toast(error.message, true);
    else toast("Settings saved");
  });

  init().catch((err) => {
    $("loginView").hidden = false;
    $("loginErr").textContent = "Could not connect: " + err.message;
  });
})();
