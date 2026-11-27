(() => {
  const $ = (id) => document.getElementById(id);
  const PACKS = [1, 4, 10, 20];
  const PRODUCTS = ["Walmasta", "AntiDust", "Silk Glamour", "Easy Clean", "Bison"];
  const BASES = ["P1", "P0", "N2", "N1", "Yellow", "Ultra White"];
  const money = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(n));
  let supabase = null;
  let currentShade = null;
  let currentRates = {};
  let currentBaseRates = {};
  let baseGstPercent = 13;
  let colourantGstPercent = 18;
  let selectedPack = 1;
  let adminUnlocked=false;
  let adminUid="4c415b74-e789-4a4d-b326-478b272da694";

  function setMessage(id, message, type = "") {
    const el = $(id);
    el.textContent = message || "";
    el.className = "message" + (type ? " " + type : "");
  }
  function setLoading(on) { $("loading").classList.toggle("hidden", !on); }
  function validConfig() {
    const c = window.APP_CONFIG || {};
    return c.SUPABASE_URL && c.SUPABASE_ANON_KEY &&
      !c.SUPABASE_URL.includes("PASTE_") && !c.SUPABASE_ANON_KEY.includes("PASTE_");
  }
  function showApp(session) {
  $("authPanel").classList.add("hidden");
  $("mainApp").classList.remove("hidden");
  $("logoutBtn").classList.toggle("hidden",!session);

  if (!session) {
    adminUnlocked = false;
  }
}
  function switchTab(tab) {

  if (tab === "admin" && !adminUnlocked) {
  $("authPanel").classList.remove("hidden");
  
  return;
}

  document.querySelectorAll(".tab").forEach(b =>
    b.classList.toggle("active", b.dataset.tab === tab)
  );

  $("calculatorTab").classList.toggle("hidden", tab !== "calculator");
  $("adminTab").classList.toggle("hidden", tab !== "admin");
}
  function getInputNumber(id) {
    const raw = $(id).value.trim();
    return raw === "" ? null : Number(raw);
  }
  function validateCode(code) { return /^[a-zA-Z0-9]{6}$/.test(code); }
  function packInput(prefix, pack) { return $(prefix + pack); }

  async function loadSettings() {
    const { data, error } = await supabase.from("app_settings").select("key,value").in("key", ["base_gst_percent", "colourant_gst_percent"]);
    if (error) throw error;
    const settings = Object.fromEntries((data || []).map(row => [row.key, Number(row.value)]));
    baseGstPercent = settings.base_gst_percent ?? 13;
    colourantGstPercent = settings.colourant_gst_percent ?? 18;
    $("baseGstRate").value = baseGstPercent;
    $("colourantGstRate").value = colourantGstPercent;
  }

  async function searchShade(event) {
    event.preventDefault();
    setMessage("searchMessage", "");
    $("shadeResult").classList.add("hidden");
    const code = $("searchCode").value.trim().toUpperCase();
    const product = $("searchProduct").value;
    if (!validateCode(code)) return setMessage("searchMessage", "Enter a valid 6-character hexadecimal colour code.", "error");
    if (!product) return setMessage("searchMessage", "Select a product first.", "error");

    setLoading(true);
    try {
      const { data: shade, error } = await supabase.from("shade_products")
        .select("id, colour_code, colour_name, product, base")
        .eq("colour_code", code).eq("product", product).maybeSingle();
      if (error) throw error;
      if (!shade) {
        setMessage("searchMessage", " ⚠ Please check in Laptop .", "error");
        return;
      }
      const [{ data: colourRates, error: cErr }, { data: baseRates, error: bErr }] = await Promise.all([
        supabase.from("colourant_rates").select("pack_l, price").eq("shade_product_id", shade.id),
        supabase.from("base_rates").select("pack_l, price").eq("product", shade.product).eq("base", shade.base)
      ]);
      if (cErr) throw cErr;
      if (bErr) throw bErr;
      currentShade = shade;
      currentRates = Object.fromEntries((colourRates || []).map(r => [Number(r.pack_l), r.price]));
      currentBaseRates = Object.fromEntries((baseRates || []).map(r => [Number(r.pack_l), r.price]));
      $("resultCode").textContent = shade.colour_code;
      $("resultName").textContent = shade.colour_name;
      $("resultBase").textContent = shade.base;
      $("resultProduct").textContent = shade.product;
      renderPacks();
      $("shadeResult").classList.remove("hidden");
      setMessage("searchMessage", "");
    } catch (err) {
      setMessage("searchMessage", err.message || "Could not load shade.", "error");
    } finally {
      setLoading(false);
    }
  }

  function renderPacks() {
    const grid = $("packGrid");
    grid.innerHTML = "";
    let visible = 0;
    PACKS.forEach(pack => {
      const colourant = currentRates[pack];
      const base = currentBaseRates[pack];
      // NULL/missing on either rate means this pack is not available.
      if (colourant === null || colourant === undefined || base === null || base === undefined) return;
      const total = Number(colourant) * (1 + colourantGstPercent / 100)
        + Number(base) * (1 + baseGstPercent / 100);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pack-card" + (selectedPack === pack ? " selected" : "");
      button.innerHTML = `<span class="pack-size">${pack} LTR</span><span class="pack-price">${money(total)}</span><span class="pack-caption">Including GST</span>`;
      button.addEventListener("click", () => {
        selectedPack = pack;
        renderPacks();
        renderBreakdown(pack);
      });
      grid.appendChild(button);
      visible++;
    });
    if (!visible) {
      grid.innerHTML = '<p class="muted small">No pack prices entered for this shade and base yet.</p>';
      $("breakdownPanel").classList.add("hidden");
    } else {
      const firstAvailable = PACKS.find(p => currentRates[p] != null && currentBaseRates[p] != null);
      if (!(currentRates[selectedPack] != null && currentBaseRates[selectedPack] != null)) selectedPack = firstAvailable;
      renderBreakdown(selectedPack);
    }
  }

  function renderBreakdown(pack) {
    const colourant = Number(currentRates[pack]);
    const base = Number(currentBaseRates[pack]);
    const subtotal = colourant + base;
    const baseGst = base * baseGstPercent / 100;
    const colourantGst = colourant * colourantGstPercent / 100;
    const total = (base + baseGst) + (colourant + colourantGst);
    $("breakdownTitle").textContent = `${pack} LTR`;
    $("gstLabel").textContent = `Base ${baseGstPercent}% · Colourant ${colourantGstPercent}%`;
    $("colourantValue").textContent = money(colourant);
    $("baseValue").textContent = money(base);
    $("subtotalValue").textContent = money(subtotal);
    $("baseGstValue").textContent = money(baseGst);
    $("colourantGstValue").textContent = money(colourantGst);
    $("finalValue").textContent = money(total);
    $("breakdownPanel").classList.remove("hidden");
  }

  async function saveShade(event) {
    event.preventDefault();
    setMessage("shadeSaveMessage", "");
    const code = $("adminCode").value.trim().toUpperCase();
    const name = $("adminColourName").value.trim();
    const product = $("adminProduct").value;
    const base = $("adminBase").value;
    if (!validateCode(code)) return setMessage("shadeSaveMessage", "Colour code must be exactly 6 hexadecimal characters.", "error");
    if (!name || !product || !base) return setMessage("shadeSaveMessage", "Fill colour name, product and base.", "error");
    const rates = PACKS.map(pack => ({ pack_l: pack, price: getInputNumber("c" + pack) }));
    setLoading(true);
    try {
      const { data: shade, error } = await supabase.from("shade_products")
        .upsert({ colour_code: code, colour_name: name, product, base }, { onConflict: "colour_code,product" })
        .select("id").single();
      if (error) throw error;
      const rows = rates.map(r => ({ shade_product_id: shade.id, pack_l: r.pack_l, price: r.price }));
      const { error: rateError } = await supabase.from("colourant_rates").upsert(rows, { onConflict: "shade_product_id,pack_l" });
      if (rateError) throw rateError;
      setMessage("shadeSaveMessage", "Shade and colourant prices saved.", "success");
      $("shadeForm").reset();
    } catch (err) {
      setMessage("shadeSaveMessage", err.message || "Could not save shade.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function saveBaseRates(event) {
    event.preventDefault();
    setMessage("baseSaveMessage", "");
    const product = $("rateProduct").value;
    const base = $("rateBase").value;
    if (!product || !base) return setMessage("baseSaveMessage", "Select product and base.", "error");
    const rows = PACKS.map(pack => ({
      product, base, pack_l: pack, price: getInputNumber("b" + pack)
    }));
    setLoading(true);
    try {
      const { error } = await supabase.from("base_rates").upsert(rows, { onConflict: "product,base,pack_l" });
      if (error) throw error;
      setMessage("baseSaveMessage", "Base rates updated. New prices will apply to all shades using this product and base.", "success");
      $("baseRateForm").reset();
    } catch (err) {
      setMessage("baseSaveMessage", err.message || "Could not save base rates.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function saveGst(event) {
    event.preventDefault();
    const baseValue = Number($("baseGstRate").value);
    const colourantValue = Number($("colourantGstRate").value);
    if (![baseValue, colourantValue].every(v => Number.isFinite(v) && v >= 0 && v <= 100))
      return setMessage("gstSaveMessage", "Enter both GST rates between 0 and 100.", "error");
    setLoading(true);
    try {
      const rows = [
        { key: "base_gst_percent", value: String(baseValue) },
        { key: "colourant_gst_percent", value: String(colourantValue) }
      ];
      const { error } = await supabase.from("app_settings").upsert(rows, { onConflict: "key" });
      if (error) throw error;
      baseGstPercent = baseValue;
      colourantGstPercent = colourantValue;
      setMessage("gstSaveMessage", "Separate GST rates saved.", "success");
      if (currentShade) renderPacks();
    } catch (err) {
      setMessage("gstSaveMessage", err.message || "Could not save GST.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleAuth(event) {
    event.preventDefault();
    setMessage("authMessage", "");
    if (!supabase) return setMessage("authMessage", "Add Supabase URL and anon key in config.js first.", "error");
    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.session.user.id !== adminUid) {
  await supabase.auth.signOut();
  throw new Error("Not authorized as admin");
}

adminUnlocked = true;

$("authPanel").classList.add("hidden");
$("mainApp").classList.remove("hidden");

switchTab("admin");

await loadSettings();
    } catch (err) {
      setMessage("authMessage", err.message || "Authentication failed.", "error");
    } finally {
      setLoading(false);
    }
  }

  function setup() {
    $("cancelAdminLogin").addEventListener("click", () => {
  $("authPanel").classList.add("hidden");
  switchTab("calculator");
});
    if (window.supabase && validConfig()) {
      supabase = window.supabase.createClient(window.APP_CONFIG.SUPABASE_URL, window.APP_CONFIG.SUPABASE_ANON_KEY);
    }
    $("authForm").addEventListener("submit", handleAuth);
    $("logoutBtn").addEventListener("click", async () => {
  await supabase.auth.signOut();
  adminUnlocked = false;
  $("authForm").reset();
  $("authPassword").value="";
  showApp(null);
  switchTab("calculator");
});
    document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));
    $("searchForm").addEventListener("submit", searchShade);
    $("shadeForm").addEventListener("submit", saveShade);
    $("baseRateForm").addEventListener("submit", saveBaseRates);
    $("gstForm").addEventListener("submit", saveGst);

    if (!supabase) {
      setMessage("authMessage", "Setup needed: create a Supabase project, run supabase-schema.sql, then add the Project URL and anon key in config.js.", "error");
    } else {
      supabase.auth.getSession().then(async ({ data }) => {
        showApp(data.session);
        if (data.session) {
          try { await loadSettings(); } catch (e) { setMessage("searchMessage", e.message, "error"); }
        }
      });
      supabase.auth.onAuthStateChange((_event, session) => showApp(session));
    }
  }

  setup();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
})();
