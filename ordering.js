/* Capri native online ordering: menu, item options, cart drawer, demo checkout, confirmation. */
(function () {
  "use strict";
  const MENU = window.CAPRI_MENU;
  if (!MENU) return;
  const ITEMS = MENU.items;
  const CATS = MENU.categories;
  const STORE_KEY = "capri-native-order-v1";
  const TAX_RATE = 0.0825;
  const HOURS = { open: 16 * 60, close: 21 * 60 };
  const PREP = { pickup: 35, delivery: 45 };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const money = (n) => "$" + (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let state = { lines: [], mode: "pickup", address: { street: "", apt: "", city: "", zip: "" }, when: "asap", slot: "", tip: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (saved && Array.isArray(saved.lines)) state = Object.assign(state, saved);
  } catch (e) { /* ignore */ }
  state.lines = state.lines.filter((l) => l.gift || ITEMS[l.itemId]);
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }

  const PIZZA_SIZES = ["baby-pizza-7", "small-pizza-12", "large-pizza-14"].filter((id) => ITEMS[id]);
  function panPartner(id) {
    const it = ITEMS[id];
    if (!it || !it.pan) return null;
    const norm = (n) => n.toLowerCase().replace(/\(.*?\)/g, "").replace(/\b(large|lg|family|fam)\b/g, "").replace(/[^a-z]/g, "");
    const want = it.pan === "Half Pan" ? "Full Pan" : "Half Pan";
    const key = norm(it.name);
    return Object.values(ITEMS).find((o) => o.pan === want && norm(o.name) === key && !o.oos) || null;
  }
  function basePrice(item) { return item.price != null ? item.price : 0; }
  function priceLabel(item) {
    if (item.price != null) return money(item.price);
    const req = (item.groups || []).find((g) => g.min > 0 && g.options.some((o) => o.price > 0));
    if (req) return "From " + money(Math.min.apply(null, req.options.filter((o) => o.price > 0).map((o) => o.price)));
    return "Call for price";
  }
  function purchasable(item) {
    if (item.oos) return false;
    if (item.price != null) return true;
    return (item.groups || []).some((g) => g.options.some((o) => o.price > 0));
  }
  function titleCase(s) {
    if (s !== s.toUpperCase()) return esc(s);
    return esc(s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())).replace(/\bAnd\b/g, "&amp;");
  }

  const shell = $("#coShell"), overlay = $("#coOverlay");
  const cartEl = $("#coCart"), cartOverlay = $("#coCartOverlay");
  const modal = $("#coModal"), modalOverlay = $("#coModalOverlay");
  let activeCat = CATS[0].id;
  let lastFocus = null;
  let view = "menu";

  function chicagoNow() {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    return { y: +get("year"), m: +get("month"), d: +get("day"), hh: +get("hour") % 24, mm: +get("minute") };
  }
  function nowFloat() { const n = chicagoNow(); return new Date(n.y, n.m - 1, n.d, n.hh, n.mm); }
  function isOpenDay(d) { return d.getDay() !== 1; }
  function fmtDay(d) { return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); }
  function fmtTime(d) { return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
  function dayKey(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function localKey(d) { return dayKey(d) + "T" + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function parseKey(k) {
    if (!k) return null;
    const parts = k.split("T");
    if (parts.length < 2) return null;
    const dmy = parts[0].split("-").map(Number);
    const hm = parts[1].split(":").map(Number);
    return new Date(dmy[0], dmy[1] - 1, dmy[2], hm[0], hm[1]);
  }
  function isOpenNow() {
    const n = nowFloat();
    const mins = n.getHours() * 60 + n.getMinutes();
    return isOpenDay(n) && mins >= HOURS.open && mins < HOURS.close - 15;
  }
  function leadHours() {
    return state.lines.reduce((m, l) => Math.max(m, (ITEMS[l.itemId] && ITEMS[l.itemId].notice) || 0), 0);
  }
  function slotsForDay(day, earliest) {
    const out = [];
    if (!isOpenDay(day)) return out;
    for (let t = HOURS.open; t <= HOURS.close; t += 15) {
      const s = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(t / 60), t % 60);
      if (s >= earliest) out.push(s);
    }
    return out;
  }
  function earliestTime() {
    const n = nowFloat();
    const lead = leadHours();
    let e = new Date(n.getTime() + PREP[state.mode] * 60000);
    if (lead) { const l = new Date(n.getTime() + lead * 3600000); if (l > e) e = l; }
    const rem = e.getMinutes() % 15;
    if (rem) e = new Date(e.getTime() + (15 - rem) * 60000);
    e.setSeconds(0, 0);
    return e;
  }
  function availableDays() {
    const e = earliestTime();
    const days = [];
    const start = new Date(e.getFullYear(), e.getMonth(), e.getDate());
    for (let i = 0; i < 28 && days.length < 10; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      if (slotsForDay(d, e).length) days.push(d);
    }
    return days;
  }
  function asapAllowed() { return leadHours() === 0 && isOpenNow(); }
  function whenLabel() {
    if (state.when === "asap" && asapAllowed()) return "ASAP (" + (state.mode === "pickup" ? "about 30 to 35 min" : "about 45 min") + ")";
    const d = parseKey(state.slot);
    return d ? fmtDay(d) + ", " + fmtTime(d) : "Scheduled";
  }
  function ensureValidTime() {
    if (state.when === "asap" && !asapAllowed()) state.when = "later";
    if (state.when === "later") {
      const d = parseKey(state.slot);
      const e = earliestTime();
      const mins = d ? d.getHours() * 60 + d.getMinutes() : -1;
      const ok = d && d >= e && isOpenDay(d) && mins >= HOURS.open && mins <= HOURS.close;
      if (!ok) {
        const days = availableDays();
        const first = days.length ? slotsForDay(days[0], e)[0] : null;
        state.slot = first ? localKey(first) : "";
      }
    }
  }

  function lineUnit(line) {
    if (line.gift) return line.amount;
    let p = line.base;
    (line.opts || []).forEach((o) => { p += o.price || 0; });
    return p;
  }
  function lineTotal(line) { return lineUnit(line) * line.qty; }
  function subtotal() { return state.lines.reduce((s, l) => s + lineTotal(l), 0); }
  function foodSubtotal() { return state.lines.reduce((s, l) => s + (l.gift ? 0 : lineTotal(l)), 0); }
  function tax() { return foodSubtotal() * TAX_RATE; }
  function tipAmount() { return foodSubtotal() * (state.tip || 0); }
  function total() { return subtotal() + tax() + tipAmount(); }
  function count() { return state.lines.reduce((s, l) => s + l.qty, 0); }

  function renderCats() {
    const nav = $("#coCats");
    nav.innerHTML = "";
    let lastMenu = "";
    CATS.forEach((c) => {
      if (c.menu !== lastMenu) {
        const lab = document.createElement("span");
        lab.className = "co-cats__group";
        lab.textContent = c.menu === "ONLINE ORDERING" ? "Menu" : c.menu === "Carryout Group Meals" ? "Group Meals" : "Merchandise";
        nav.appendChild(lab);
        lastMenu = c.menu;
      }
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = titleCase(c.name);
      b.dataset.cat = c.id;
      b.className = c.id === activeCat ? "is-active" : "";
      b.setAttribute("aria-pressed", String(c.id === activeCat));
      b.addEventListener("click", () => { activeCat = c.id; renderCats(); renderMenu(); $("#coMenu").scrollTop = 0; });
      nav.appendChild(b);
    });
  }
  function renderMenu() {
    const wrap = $("#coMenu");
    const cat = CATS.find((c) => c.id === activeCat) || CATS[0];
    wrap.innerHTML = "";
    const head = document.createElement("div");
    head.className = "co-menu__head";
    head.innerHTML = "<h3>" + titleCase(cat.name) + "</h3>" + (cat.note ? "<p>" + esc(cat.note) + "</p>" : "");
    wrap.appendChild(head);
    const list = document.createElement("div");
    list.className = "co-list";
    cat.items.forEach((id) => {
      const it = ITEMS[id];
      const row = document.createElement("article");
      row.className = "co-item" + (it.oos ? " is-oos" : "");
      const notice = it.notice ? '<span class="co-flag">Requires ' + it.notice + " hr notice</span>" : "";
      const pan = it.pan ? '<span class="co-flag co-flag--pan">' + it.pan + "</span>" : "";
      const opts = (it.groups || []).length ? '<span class="co-opts-hint">Options available</span>' : "";
      row.innerHTML = '<div class="co-item__copy"><h4>' + esc(it.name) + "</h4>" +
        (it.desc ? "<p>" + esc(it.desc) + "</p>" : "") +
        '<div class="co-item__meta"><span class="co-item__price">' + priceLabel(it) + "</span>" + pan + notice + opts + "</div></div>";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "co-add";
      if (!purchasable(it)) {
        btn.textContent = it.oos ? "Sold out" : "Call to order";
        btn.disabled = true;
      } else {
        btn.innerHTML = '<span aria-hidden="true">+</span> Add to Cart';
        btn.setAttribute("aria-label", "Add " + it.name + " to cart");
        btn.addEventListener("click", () => openItem(id));
      }
      row.appendChild(btn);
      list.appendChild(row);
    });
    wrap.appendChild(list);
  }
  function renderFulfill() {
    $$("#coFulfill [data-mode]").forEach((b) => {
      const on = b.dataset.mode === state.mode;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    $("#coFulfillNote").textContent = state.mode === "pickup"
      ? "Pickup at 6480 E Riverside Blvd, Loves Park. Usually 30 to 35 minutes."
      : "Delivery: enter your address in the cart.";
  }

  let draft = null;
  function openItem(id, editIndex) {
    const it = ITEMS[id];
    if (!it) return;
    if (modal.hidden) lastFocus = document.activeElement;
    if (editIndex != null) {
      const line = state.lines[editIndex];
      draft = { itemId: line.itemId, qty: line.qty, sel: JSON.parse(JSON.stringify(line.sel || {})), note: line.note || "", editIndex: editIndex };
    } else {
      draft = { itemId: id, qty: 1, sel: {}, note: "", editIndex: null };
    }
    renderModal();
    modal.hidden = false;
    modalOverlay.hidden = false;
    document.body.style.overflow = "hidden";
    const f = modal.querySelector("button, input, select, textarea");
    if (f) f.focus();
  }
  function closeModal() {
    modal.hidden = true;
    modalOverlay.hidden = true;
    draft = null;
    if (shell.hidden && cartEl.hidden) document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function getSel(path) { return draft.sel[path] || []; }
  function toggleSel(path, idx, group) {
    const single = group.max === 1;
    let cur = getSel(path).slice();
    if (single) cur = cur.includes(idx) && !(group.min > 0) ? [] : [idx];
    else if (cur.includes(idx)) cur = cur.filter((i) => i !== idx);
    else {
      if (group.max && cur.length >= group.max) cur.shift();
      cur.push(idx);
    }
    draft.sel[path] = cur;
  }
  function groupRule(g) {
    if (g.min && g.max && g.min === g.max) return "Required &middot; Select " + g.min;
    if (g.min && g.max) return "Required &middot; Select " + g.min + " to " + g.max;
    if (g.min) return "Required &middot; Select at least " + g.min;
    if (g.max === 1) return "Optional &middot; Select up to 1";
    if (g.max) return "Optional &middot; Select up to " + g.max;
    return "Optional";
  }
  function renderGroups(groups, prefix, depth) {
    let html = "";
    (groups || []).forEach((g, gi) => {
      const path = prefix + gi;
      const chosen = getSel(path);
      html += '<fieldset class="co-group' + (depth ? " co-group--nested" : "") + '">';
      html += "<legend><span>" + esc(g.name) + '</span><em class="' + (g.min ? "is-req" : "") + '">' + groupRule(g) + "</em></legend>";
      html += '<div class="co-group__opts">';
      g.options.forEach((o, oi) => {
        const on = chosen.includes(oi);
        const single = g.max === 1;
        html += '<label class="co-opt' + (on ? " is-on" : "") + (o.oos ? " is-oos" : "") + '">' +
          '<input type="' + (single ? "radio" : "checkbox") + '" name="g' + path.replace(/\W/g, "_") + '" data-path="' + path + '" data-oi="' + oi + '"' + (on ? " checked" : "") + (o.oos ? " disabled" : "") + " />" +
          '<span class="co-opt__name">' + esc(o.name) + (o.oos ? " (sold out)" : "") + "</span>" +
          (o.price ? '<span class="co-opt__price">+' + money(o.price) + "</span>" : "") + "</label>";
        if (on && o.groups && o.groups.length) html += '<div class="co-nested">' + renderGroups(o.groups, path + "." + oi + "/", depth + 1) + "</div>";
      });
      html += "</div></fieldset>";
    });
    return html;
  }
  function findGroup(groups, path) {
    const parts = path.split("/");
    let gs = groups;
    for (let i = 0; i < parts.length; i++) {
      const gi = +parts[i];
      if (i === parts.length - 1) return gs[gi];
      const g = gs[gi];
      const next = parts[i + 1];
      const oi = +next.split(".")[0];
      gs = g.options[oi].groups;
      parts[i + 1] = next.split(".").slice(1).join(".");
    }
    return null;
  }
  function collectOpts(groups, prefix, sel, out) {
    out = out || [];
    (groups || []).forEach((g, gi) => {
      const path = prefix + gi;
      (sel[path] || []).forEach((oi) => {
        const o = g.options[oi];
        if (!o) return;
        out.push({ group: g.name, name: o.name, price: o.price || 0 });
        if (o.groups) collectOpts(o.groups, path + "." + oi + "/", sel, out);
      });
    });
    return out;
  }
  function missingRequired(groups, prefix, sel, out) {
    out = out || [];
    (groups || []).forEach((g, gi) => {
      const path = prefix + gi;
      const chosen = sel[path] || [];
      if (g.min && chosen.length < g.min) out.push(g.name + " (select " + g.min + ")");
      chosen.forEach((oi) => {
        const o = g.options[oi];
        if (o && o.groups) missingRequired(o.groups, path + "." + oi + "/", sel, out);
      });
    });
    return out;
  }
  function draftUnit() {
    const it = ITEMS[draft.itemId];
    let p = basePrice(it);
    collectOpts(it.groups, "", draft.sel).forEach((o) => { p += o.price || 0; });
    return p;
  }
  function renderModal() {
    const it = ITEMS[draft.itemId];
    let variant = "";
    if (PIZZA_SIZES.includes(draft.itemId)) {
      variant = '<fieldset class="co-group"><legend><span>Size</span><em class="is-req">Required &middot; Select 1</em></legend><div class="co-sizes">' +
        PIZZA_SIZES.map((sid) => '<label class="co-size' + (sid === draft.itemId ? " is-on" : "") + '"><input type="radio" name="coSize" value="' + sid + '"' + (sid === draft.itemId ? " checked" : "") + " /><span>" + esc(ITEMS[sid].name.replace(" Pizza", "")) + "</span><b>" + money(ITEMS[sid].price) + "</b></label>").join("") +
        "</div></fieldset>";
    }
    const partner = panPartner(draft.itemId);
    if (it.pan && partner) {
      const half = it.pan === "Half Pan" ? it : partner;
      const full = it.pan === "Full Pan" ? it : partner;
      variant = '<fieldset class="co-group"><legend><span>Pan size</span><em class="is-req">Required &middot; Select 1</em></legend><div class="co-sizes">' +
        [[half, "Half Pan", "8 to 10 servings"], [full, "Full Pan", "25 to 30 servings"]].map((row) => '<label class="co-size' + (row[0].id === draft.itemId ? " is-on" : "") + '"><input type="radio" name="coPan" value="' + row[0].id + '"' + (row[0].id === draft.itemId ? " checked" : "") + " /><span>" + row[1] + "<small>" + row[2] + "</small></span><b>" + money(row[0].price) + "</b></label>").join("") +
        "</div></fieldset>";
    } else if (it.pan) {
      variant = '<p class="co-panline"><span class="co-flag co-flag--pan">' + it.pan + "</span></p>";
    }
    const notice = it.notice ? '<p class="co-notice"><strong>Requires ' + it.notice + " hr notice.</strong> Pickup or delivery times for this order start at least " + it.notice + " hours from now.</p>" : "";
    modal.innerHTML = '<header class="co-modal__head"><div><span class="co-kicker">' + (draft.editIndex != null ? "Edit item" : "Customize") + '</span><h2 id="coModalTitle">' + esc(it.name) + "</h2></div>" +
      '<button type="button" class="co-close" data-close-modal aria-label="Close item options">&times;</button></header>' +
      '<div class="co-modal__body">' +
      (it.desc ? '<p class="co-modal__desc">' + esc(it.desc) + "</p>" : "") +
      '<p class="co-modal__price">' + priceLabel(it) + "</p>" +
      notice + variant +
      renderGroups(it.groups, "", 0) +
      '<div class="co-note"><label for="coItemNote">Special instructions (optional)</label><textarea id="coItemNote" rows="2" maxlength="200" placeholder="Anything the kitchen should know?">' + esc(draft.note) + "</textarea></div>" +
      '<p class="co-error" id="coModalError" role="alert" hidden></p>' +
      "</div>" +
      '<footer class="co-modal__foot"><div class="co-qty" role="group" aria-label="Quantity">' +
      '<button type="button" data-q="-1" aria-label="Decrease quantity">&minus;</button><span id="coModalQty" aria-live="polite">' + draft.qty + '</span><button type="button" data-q="1" aria-label="Increase quantity">+</button></div>' +
      '<button type="button" class="co-primary" id="coModalAdd">' + (draft.editIndex != null ? "Update item" : "Add to Cart") + ' &middot; <span id="coModalTotal">' + money(draftUnit() * draft.qty) + "</span></button></footer>";
  }
  modal.addEventListener("change", (e) => {
    if (!draft) return;
    const t = e.target;
    if (t.name === "coSize" || t.name === "coPan") {
      draft = { itemId: t.value, qty: draft.qty, sel: {}, note: $("#coItemNote") ? $("#coItemNote").value : draft.note, editIndex: draft.editIndex };
      renderModal();
      const again = modal.querySelector('input[value="' + t.value + '"]');
      if (again) again.focus();
      return;
    }
    if (t.dataset && t.dataset.path != null) {
      const it = ITEMS[draft.itemId];
      const g = findGroup(it.groups, t.dataset.path);
      draft.note = $("#coItemNote") ? $("#coItemNote").value : draft.note;
      toggleSel(t.dataset.path, +t.dataset.oi, g);
      const body = $(".co-modal__body");
      const scroll = body.scrollTop;
      renderModal();
      $(".co-modal__body").scrollTop = scroll;
      const again = modal.querySelector('[data-path="' + t.dataset.path + '"][data-oi="' + t.dataset.oi + '"]');
      if (again) again.focus();
    }
  });
  modal.addEventListener("click", (e) => {
    if (e.target.closest("[data-close-modal]")) return closeModal();
    const q = e.target.closest("[data-q]");
    if (q && draft) {
      draft.qty = Math.max(1, draft.qty + (+q.dataset.q));
      $("#coModalQty").textContent = String(draft.qty);
      $("#coModalTotal").textContent = money(draftUnit() * draft.qty);
    }
    if (e.target.closest("#coModalAdd") && draft) {
      const it = ITEMS[draft.itemId];
      const missing = missingRequired(it.groups, "", draft.sel);
      if (missing.length) {
        const err = $("#coModalError");
        err.hidden = false;
        err.textContent = "Please choose: " + missing.join(", ");
        err.scrollIntoView({ block: "nearest" });
        return;
      }
      draft.note = $("#coItemNote").value.trim();
      const line = { itemId: draft.itemId, qty: draft.qty, sel: draft.sel, note: draft.note, base: basePrice(it), opts: collectOpts(it.groups, "", draft.sel) };
      if (draft.editIndex != null) state.lines[draft.editIndex] = line;
      else {
        const key = JSON.stringify([line.itemId, line.sel, line.note]);
        const same = state.lines.find((l) => !l.gift && JSON.stringify([l.itemId, l.sel, l.note || ""]) === key);
        if (same) same.qty += line.qty; else state.lines.push(line);
      }
      const edited = draft.editIndex != null;
      save();
      closeModal();
      renderCart();
      updateCounts();
      if (!edited) noticePop(it.name + " added to cart");
    }
  });
  modalOverlay.addEventListener("click", closeModal);

  function lineOptionsText(line) {
    const bits = [];
    const it = ITEMS[line.itemId];
    if (it && it.pan) bits.push(it.pan);
    (line.opts || []).forEach((o) => bits.push(o.name + (o.price ? " (+" + money(o.price) + ")" : "")));
    if (line.note) bits.push("Note: " + line.note);
    return bits.join(" · ");
  }
  function renderCart() {
    const body = $("#coCartBody");
    const foot = $("#coCartFoot");
    ensureValidTime();
    if (!state.lines.length) {
      body.innerHTML = '<div class="co-empty"><p>Your cart is empty.</p><button type="button" class="co-primary" data-browse>Browse the menu</button></div>';
      foot.innerHTML = "";
      return;
    }
    const lead = leadHours();
    body.innerHTML = state.lines.map((l, i) => {
      if (l.gift) {
        return '<div class="co-line"><div class="co-line__main"><h3>Capri eGift Card</h3><p class="co-line__opts">' + money(l.amount) + (l.to ? " · For " + esc(l.to) : "") + (l.from ? " · From " + esc(l.from) : "") + " · Send by " + esc(l.via) + (l.msg ? " · &ldquo;" + esc(l.msg) + "&rdquo;" : "") + "</p>" +
          '<div class="co-line__actions"><button type="button" data-remove="' + i + '">Remove</button></div></div>' +
          '<div class="co-line__side"><div class="co-qty co-qty--sm"><button type="button" data-lq="' + i + '" data-d="-1" aria-label="Decrease quantity">&minus;</button><span>' + l.qty + '</span><button type="button" data-lq="' + i + '" data-d="1" aria-label="Increase quantity">+</button></div><strong>' + money(lineTotal(l)) + "</strong></div></div>";
      }
      const it = ITEMS[l.itemId];
      return '<div class="co-line"><div class="co-line__main"><h3>' + esc(it.name) + "</h3>" +
        (it.notice ? '<span class="co-flag">Requires ' + it.notice + " hr notice</span>" : "") +
        (lineOptionsText(l) ? '<p class="co-line__opts">' + esc(lineOptionsText(l)) + "</p>" : "") +
        '<div class="co-line__actions"><button type="button" data-edit="' + i + '">Edit</button><button type="button" data-remove="' + i + '">Remove</button></div></div>' +
        '<div class="co-line__side"><div class="co-qty co-qty--sm"><button type="button" data-lq="' + i + '" data-d="-1" aria-label="Decrease quantity of ' + esc(it.name) + '">&minus;</button><span>' + l.qty + '</span><button type="button" data-lq="' + i + '" data-d="1" aria-label="Increase quantity of ' + esc(it.name) + '">+</button></div><strong>' + money(lineTotal(l)) + "</strong></div></div>";
    }).join("") + (lead ? '<p class="co-notice co-notice--cart"><strong>' + lead + " hr notice required.</strong> Your cart has an item that needs at least " + lead + " hours notice, so earlier times are unavailable.</p>" : "");

    const days = availableDays();
    const e = earliestTime();
    let timeHtml = '<div class="co-when"><h3>When</h3><div class="co-seg co-seg--sm" role="group" aria-label="Order time">' +
      '<button type="button" data-when="asap" aria-pressed="' + (state.when === "asap") + '"' + (asapAllowed() ? "" : " disabled") + ">ASAP</button>" +
      '<button type="button" data-when="later" aria-pressed="' + (state.when === "later") + '">Schedule</button></div>';
    if (!asapAllowed()) {
      timeHtml += '<p class="co-when__hint">' + (lead ? "ASAP is unavailable because of the " + lead + " hr notice." : "ASAP is available during dinner hours, Tue to Sun, 4:00 PM to 9:00 PM.") + "</p>";
    }
    if (state.when === "later") {
      const sel = parseKey(state.slot);
      const selDay = sel ? dayKey(sel) : (days[0] ? dayKey(days[0]) : "");
      timeHtml += '<div class="co-when__pick"><label>Day<select id="coDay">' + days.map((d) => '<option value="' + dayKey(d) + '"' + (dayKey(d) === selDay ? " selected" : "") + ">" + fmtDay(d) + "</option>").join("") + "</select></label>";
      const dayObj = days.find((d) => dayKey(d) === selDay) || days[0];
      const slots = dayObj ? slotsForDay(dayObj, e) : [];
      timeHtml += '<label>Time<select id="coSlot">' + slots.map((s) => '<option value="' + localKey(s) + '"' + (sel && localKey(s) === state.slot ? " selected" : "") + ">" + fmtTime(s) + "</option>").join("") + "</select></label></div>";
      if (lead) timeHtml += '<p class="co-when__hint">Earliest available: ' + fmtDay(e) + ", " + fmtTime(e) + " or later.</p>";
    }
    timeHtml += "</div>";

    let addr = "";
    if (state.mode === "delivery") {
      addr = '<div class="co-addr"><h3>Delivery address</h3>' +
        '<label>Street address<input id="coStreet" type="text" autocomplete="street-address" value="' + esc(state.address.street) + '" placeholder="123 Main St" /></label>' +
        '<div class="co-addr__row"><label>Apt / suite<input id="coApt" type="text" value="' + esc(state.address.apt) + '" /></label>' +
        '<label>City<input id="coCity" type="text" autocomplete="address-level2" value="' + esc(state.address.city) + '" placeholder="Rockford" /></label>' +
        '<label>ZIP<input id="coZip" type="text" inputmode="numeric" autocomplete="postal-code" value="' + esc(state.address.zip) + '" placeholder="61111" /></label></div>' +
        '<p class="co-error" id="coAddrError" role="alert" hidden></p></div>';
    }

    foot.innerHTML =
      '<div class="co-seg co-seg--foot" role="group" aria-label="Pickup or delivery"><button type="button" data-mode="pickup" aria-pressed="' + (state.mode === "pickup") + '">Pickup</button><button type="button" data-mode="delivery" aria-pressed="' + (state.mode === "delivery") + '">Delivery</button></div>' +
      addr + timeHtml +
      '<dl class="co-sums"><div><dt>Subtotal</dt><dd>' + money(subtotal()) + "</dd></div>" +
      "<div><dt>Estimated tax</dt><dd>" + money(tax()) + "</dd></div>" +
      '<div class="co-sums__total"><dt>Estimated total</dt><dd>' + money(subtotal() + tax()) + "</dd></div></dl>" +
      '<button type="button" class="co-primary co-primary--full" id="coGoCheckout">Checkout &middot; ' + money(subtotal() + tax()) + "</button>" +
      '<p class="co-fineprint">Tax is estimated. Hours: Tue to Sun, 4:00 PM to 9:00 PM. Closed Monday.</p>';
    $$(".co-seg--foot [data-mode]", foot).forEach((b) => b.classList.toggle("is-active", b.dataset.mode === state.mode));
    $$("[data-when]", foot).forEach((b) => b.classList.toggle("is-active", b.dataset.when === state.when));
  }
  function updateCounts() {
    const c = count();
    $("#coCartCount").textContent = String(c);
    $("#coFabCount").textContent = String(c);
    $("#coFabTotal").textContent = money(subtotal());
    showFab();
  }
  function showFab() {
    $("#coFab").hidden = !(count() > 0 && cartEl.hidden && shell.hidden);
  }

  cartEl.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-browse]")) { closeCart(); openShell(); return; }
    const rm = t.closest("[data-remove]");
    if (rm) { state.lines.splice(+rm.dataset.remove, 1); save(); renderCart(); updateCounts(); return; }
    const ed = t.closest("[data-edit]");
    if (ed) { const i = +ed.dataset.edit; openItem(state.lines[i].itemId, i); return; }
    const lq = t.closest("[data-lq]");
    if (lq) {
      const i = +lq.dataset.lq;
      state.lines[i].qty += +lq.dataset.d;
      if (state.lines[i].qty <= 0) state.lines.splice(i, 1);
      save(); renderCart(); updateCounts(); return;
    }
    const md = t.closest("[data-mode]");
    if (md) { setMode(md.dataset.mode); return; }
    const wh = t.closest("[data-when]");
    if (wh && !wh.disabled) { state.when = wh.dataset.when; ensureValidTime(); save(); renderCart(); return; }
    if (t.closest("#coGoCheckout")) {
      if (state.mode === "delivery") {
        const a = state.address;
        if (!a.street.trim() || !a.city.trim() || !a.zip.trim()) {
          const err = $("#coAddrError");
          err.hidden = false;
          err.textContent = "Please enter the delivery street address, city, and ZIP.";
          return;
        }
      }
      ensureValidTime();
      closeCart();
      openCheckout();
    }
  });
  cartEl.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "coDay") {
      const e0 = earliestTime();
      const parts = t.value.split("-").map(Number);
      const slots = slotsForDay(new Date(parts[0], parts[1] - 1, parts[2]), e0);
      state.slot = slots.length ? localKey(slots[0]) : "";
      save(); renderCart();
    }
    if (t.id === "coSlot") { state.slot = t.value; save(); }
  });
  cartEl.addEventListener("input", (e) => {
    const map = { coStreet: "street", coApt: "apt", coCity: "city", coZip: "zip" };
    if (map[e.target.id]) { state.address[map[e.target.id]] = e.target.value; save(); }
  });
  function setMode(mode) {
    state.mode = mode;
    ensureValidTime();
    save();
    renderFulfill();
    if (!cartEl.hidden) renderCart();
    if (view === "checkout") renderCheckout();
  }

  let checkoutInfo = { name: "", phone: "", email: "", requests: "" };
  function summaryHtml(lines) {
    return '<ul class="co-sumlist">' + lines.map((l) => {
      if (l.gift) return "<li><span>" + l.qty + " &times; Capri eGift Card (" + money(l.amount) + ")</span><b>" + money(lineTotal(l)) + "</b></li>";
      const it = ITEMS[l.itemId];
      return "<li><span>" + l.qty + " &times; " + esc(it.name) + (lineOptionsText(l) ? "<small>" + esc(lineOptionsText(l)) + "</small>" : "") + "</span><b>" + money(lineTotal(l)) + "</b></li>";
    }).join("") + "</ul>";
  }
  function renderCheckout() {
    const co = $("#coCheckout");
    const delivery = state.mode === "delivery";
    co.innerHTML = '<div class="co-checkout__top"><button type="button" class="co-back" id="coBackCart">&larr; Back to cart</button><h3>Checkout</h3></div>' +
      '<div class="co-checkout__grid"><form class="co-form" id="coForm" novalidate>' +
      '<section class="co-block"><h4>Contact</h4>' +
      '<label>Full name<input name="name" type="text" autocomplete="name" required value="' + esc(checkoutInfo.name) + '" /></label>' +
      '<div class="co-form__row"><label>Phone<input name="phone" type="tel" autocomplete="tel" required value="' + esc(checkoutInfo.phone) + '" /></label>' +
      '<label>Email<input name="email" type="email" autocomplete="email" required value="' + esc(checkoutInfo.email) + '" /></label></div></section>' +
      '<section class="co-block"><h4>' + (delivery ? "Delivery" : "Pickup") + "</h4>" +
      '<p class="co-block__line">' + (delivery ? esc([state.address.street, state.address.apt, state.address.city, state.address.zip].filter(Boolean).join(", ")) : "6480 East Riverside Boulevard, Loves Park, IL 61111") + "</p>" +
      '<p class="co-block__line"><strong>' + esc(whenLabel()) + "</strong></p>" +
      '<label>Order notes (optional)<textarea name="requests" rows="2" maxlength="200">' + esc(checkoutInfo.requests) + "</textarea></label></section>" +
      '<section class="co-block"><h4>Tip</h4><div class="co-tips" role="group" aria-label="Tip">' +
      [[0, "No tip"], [0.15, "15%"], [0.18, "18%"], [0.2, "20%"]].map((row) => '<button type="button" data-tip="' + row[0] + '" class="' + (state.tip === row[0] ? "is-active" : "") + '" aria-pressed="' + (state.tip === row[0]) + '">' + row[1] + "</button>").join("") +
      "</div></section>" +
      '<section class="co-block co-pay"><div class="co-pay__head"><h4>Payment</h4><span class="co-demo">Demo checkout, no card is charged</span></div>' +
      '<div class="co-card">' +
      '<label class="co-card__num">Card number<span class="co-card__field"><input name="card" inputmode="numeric" autocomplete="cc-number" placeholder="1234 1234 1234 1234" maxlength="19" /><span class="co-brands" aria-hidden="true"><i>VISA</i><i>MC</i><i>AMEX</i></span></span></label>' +
      '<div class="co-form__row"><label>Expiration<span class="co-card__field"><input name="exp" inputmode="numeric" autocomplete="cc-exp" placeholder="MM / YY" maxlength="7" /></span></label>' +
      '<label>CVC<span class="co-card__field"><input name="cvc" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4" /></span></label></div>' +
      '<label>ZIP code<span class="co-card__field"><input name="cardzip" inputmode="numeric" autocomplete="postal-code" placeholder="61111" maxlength="5" /></span></label>' +
      "</div>" +
      '<p class="co-testcard">Test card: <code>4242 4242 4242 4242</code>, any future expiry, any CVC.</p>' +
      '<p class="co-error" id="coFormError" role="alert" hidden></p>' +
      '<button type="submit" class="co-primary co-primary--full" id="coPlace">Place order &middot; ' + money(total()) + "</button>" +
      '<p class="co-fineprint">Demo checkout only. No card is charged on this preview.</p>' +
      "</section></form>" +
      '<aside class="co-summary"><h4>Order summary</h4>' + summaryHtml(state.lines) +
      '<dl class="co-sums"><div><dt>Subtotal</dt><dd>' + money(subtotal()) + "</dd></div><div><dt>Estimated tax</dt><dd>" + money(tax()) + "</dd></div>" +
      (state.tip ? "<div><dt>Tip</dt><dd>" + money(tipAmount()) + "</dd></div>" : "") +
      '<div class="co-sums__total"><dt>Estimated total</dt><dd>' + money(total()) + "</dd></div></dl>" +
      '<button type="button" class="co-link" id="coEditCart">Edit cart</button></aside></div>';
  }
  function openCheckout() {
    const pop = $("#coNoticePop"); if (pop) pop.hidden = true;
    if (!state.lines.length) return;
    view = "checkout";
    openShell(true);
    $("#coMenu").hidden = true;
    $("#coCats").hidden = true;
    $("#coFulfill").hidden = true;
    $("#coCheckout").hidden = false;
    $("#coTitle").textContent = "Checkout";
    renderCheckout();
    $("#coCheckout").scrollTop = 0;
  }
  function showMenuView() {
    view = "menu";
    $("#coMenu").hidden = false;
    $("#coCats").hidden = false;
    $("#coFulfill").hidden = false;
    $("#coCheckout").hidden = true;
    $("#coTitle").textContent = "Order Online";
  }
  $("#coCheckout").addEventListener("click", (e) => {
    if (e.target.closest("#coBackCart") || e.target.closest("#coEditCart")) { showMenuView(); openCart(); return; }
    const tip = e.target.closest("[data-tip]");
    if (tip) {
      checkoutInfo = readContact($("#coForm"));
      state.tip = +tip.dataset.tip; save(); renderCheckout();
    }
    if (e.target.closest("#coDone")) closeShell();
  });
  function readContact(form) {
    if (!form) return checkoutInfo;
    return { name: form.name.value, phone: form.phone.value, email: form.email.value, requests: form.requests.value };
  }
  $("#coCheckout").addEventListener("input", (e) => {
    const t = e.target;
    if (t.name === "card") {
      const digits = t.value.replace(/\D/g, "").slice(0, 16);
      t.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
    }
    if (t.name === "exp") {
      const d = t.value.replace(/\D/g, "").slice(0, 4);
      t.value = d.length > 2 ? d.slice(0, 2) + " / " + d.slice(2) : d;
    }
    if (t.name === "cvc" || t.name === "cardzip") t.value = t.value.replace(/\D/g, "");
  });
  $("#coCheckout").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    checkoutInfo = readContact(form);
    const err = $("#coFormError");
    const fail = (msg) => { err.hidden = false; err.textContent = msg; err.scrollIntoView({ block: "nearest" }); };
    if (!checkoutInfo.name.trim() || !checkoutInfo.phone.trim() || !checkoutInfo.email.trim()) return fail("Please enter your name, phone, and email.");
    if (!/^\S+@\S+\.\S+$/.test(checkoutInfo.email.trim())) return fail("Please enter a valid email address.");
    const card = form.card.value.replace(/\s/g, "");
    if (card !== "4242424242424242") return fail("Demo checkout: use the test card 4242 4242 4242 4242. No card is charged.");
    const exp = form.exp.value.replace(/\D/g, "");
    if (exp.length !== 4 || +exp.slice(0, 2) < 1 || +exp.slice(0, 2) > 12) return fail("Enter the card expiration as MM / YY.");
    if (form.cvc.value.length < 3) return fail("Enter the card CVC.");
    renderConfirmation();
  });

  let statusTimers = [];
  function renderConfirmation() {
    statusTimers.forEach(clearTimeout);
    statusTimers = [];
    const orderNo = "CAP-" + String(Math.floor(100000 + Math.random() * 900000));
    const delivery = state.mode === "delivery";
    const when = whenLabel();
    const snapshot = { lines: JSON.parse(JSON.stringify(state.lines)), total: total(), subtotal: subtotal(), tax: tax(), tip: tipAmount() };
    const steps = ["Order received", "Sent to kitchen", "Preparing", delivery ? "Out for delivery" : "Ready for pickup"];
    const co = $("#coCheckout");
    view = "confirm";
    $("#coTitle").textContent = "Order confirmed";
    co.innerHTML = '<div class="co-confirm">' +
      '<div class="co-confirm__badge" aria-hidden="true"><svg viewBox="0 0 52 52" width="56" height="56"><circle cx="26" cy="26" r="24" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M15 27l7.5 7.5L37 19" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
      '<p class="co-kicker co-kicker--dark">Thank you, ' + esc(checkoutInfo.name.trim().split(" ")[0]) + "</p>" +
      "<h3>Your order is confirmed</h3>" +
      '<div class="co-confirm__meta"><div><span>Order number</span><strong id="coOrderNo">' + orderNo + "</strong></div>" +
      "<div><span>" + (delivery ? "Delivery time" : "Pickup time") + "</span><strong>" + esc(when) + "</strong></div>" +
      "<div><span>" + (delivery ? "Deliver to" : "Pickup at") + "</span><strong>" + (delivery ? esc([state.address.street, state.address.city].filter(Boolean).join(", ")) : "6480 E Riverside Blvd") + "</strong></div></div>" +
      '<section class="co-status" aria-live="polite"><div class="co-status__head"><h4>Order status</h4><span class="co-status__live"><i></i> Live</span></div>' +
      '<ol class="co-steps">' + steps.map((s, i) => '<li data-step="' + i + '"><span class="co-steps__dot"></span><span class="co-steps__label">' + s + "</span></li>").join("") + "</ol>" +
      '<p class="co-status__now" id="coStatusNow">Order received</p></section>' +
      '<div class="co-confirm__summary"><h4>Order summary</h4>' + summaryHtml(snapshot.lines) +
      '<dl class="co-sums"><div><dt>Subtotal</dt><dd>' + money(snapshot.subtotal) + "</dd></div><div><dt>Estimated tax</dt><dd>" + money(snapshot.tax) + "</dd></div>" +
      (snapshot.tip ? "<div><dt>Tip</dt><dd>" + money(snapshot.tip) + "</dd></div>" : "") +
      '<div class="co-sums__total"><dt>Total</dt><dd>' + money(snapshot.total) + "</dd></div></dl></div>" +
      '<p class="co-fineprint">Demo order. No card was charged and nothing was sent to the restaurant.</p>' +
      '<button type="button" class="co-primary" id="coDone">Back to Capri</button></div>';
    state.lines = [];
    state.tip = 0;
    save();
    updateCounts();
    renderCart();
    const lis = $$(".co-steps li", co);
    const setStep = (n) => {
      lis.forEach((li, i) => {
        li.classList.toggle("is-done", i < n);
        li.classList.toggle("is-current", i === n);
      });
      const now = $("#coStatusNow");
      if (now) now.textContent = n >= steps.length - 1 ? steps[steps.length - 1] : steps[n];
    };
    setStep(0);
    statusTimers.push(setTimeout(() => setStep(1), 1800));
    statusTimers.push(setTimeout(() => setStep(2), 5200));
    statusTimers.push(setTimeout(() => { setStep(4); if (lis[3]) lis[3].classList.add("is-done"); }, 9000));
    co.scrollTop = 0;
  }

  function openShell(keepView) {
    if (shell.hidden) lastFocus = document.activeElement;
    if (!keepView) showMenuView();
    shell.hidden = false;
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    renderFulfill();
    renderCats();
    renderMenu();
    updateCounts();
    $("#coClose").focus();
  }
  function closeShell() {
    shell.hidden = true;
    overlay.hidden = true;
    if (cartEl.hidden && modal.hidden) document.body.style.overflow = "";
    showFab();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function openCart() {
    if (cartEl.hidden) lastFocus = document.activeElement;
    const pop = $("#coNoticePop"); if (pop) pop.hidden = true;
    renderCart();
    cartEl.hidden = false;
    cartOverlay.hidden = false;
    document.body.style.overflow = "hidden";
    $("#coCartClose").focus();
    showFab();
  }
  function closeCart() {
    cartEl.hidden = true;
    cartOverlay.hidden = true;
    if (shell.hidden && modal.hidden) document.body.style.overflow = "";
    showFab();
  }
  overlay.addEventListener("click", closeShell);
  cartOverlay.addEventListener("click", closeCart);
  $("#coClose").addEventListener("click", closeShell);
  $("#coCartClose").addEventListener("click", closeCart);
  $("#coCartBtn").addEventListener("click", openCart);
  $("#coFab").addEventListener("click", openCart);
  $("#coFulfill").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (b) setMode(b.dataset.mode);
  });

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-order-open]");
    if (!b) return;
    e.preventDefault();
    const id = b.getAttribute("data-order-item");
    const cat = b.getAttribute("data-order-cat");
    if (cat && CATS.some((c) => c.id === cat)) activeCat = cat;
    if (b.classList.contains("service-option")) {
      const strong = b.querySelector("strong");
      if (strong && /delivery/i.test(strong.textContent)) state.mode = "delivery";
      if (strong && /pickup/i.test(strong.textContent)) state.mode = "pickup";
      save();
    }
    if (id && ITEMS[id]) {
      const catOf = CATS.find((c) => c.items.includes(id));
      if (catOf) activeCat = catOf.id;
    }
    openShell();
    if (id && ITEMS[id] && purchasable(ITEMS[id])) openItem(id);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!modal.hidden) closeModal();
      else if (!cartEl.hidden) closeCart();
      else if (!shell.hidden) closeShell();
      return;
    }
    if (e.key === "Tab") {
      const top = !modal.hidden ? modal : !cartEl.hidden ? cartEl : !shell.hidden ? shell : null;
      if (!top) return;
      const f = $$("button:not([disabled]), [href], input:not([disabled]), select, textarea", top).filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  let noticeTimer;
  function noticePop(msg) {
    const t = $("#coNoticePop");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }

  const giftForm = $("#giftForm");
  if (giftForm) {
    giftForm.addEventListener("change", (e) => {
      if (e.target.name === "giftAmount") $("#giftCustomWrap").hidden = e.target.value !== "custom";
    });
    giftForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const choice = giftForm.querySelector('input[name="giftAmount"]:checked').value;
      let amount = choice === "custom" ? parseFloat($("#giftCustom").value) : +choice;
      const status = $("#giftMsgStatus");
      if (!(amount >= 5 && amount <= 500)) { status.textContent = "Enter a custom amount from $5 to $500."; return; }
      amount = Math.round(amount * 100) / 100;
      state.lines.push({ gift: true, amount: amount, qty: 1, to: $("#giftTo").value.trim(), from: $("#giftFrom").value.trim(), via: giftForm.querySelector('input[name="giftVia"]:checked').value, msg: $("#giftMsg").value.trim() });
      save();
      updateCounts();
      status.textContent = money(amount) + " eGift Card added to your cart.";
      openCart();
    });
  }
  const rewardsForm = $("#rewardsSignup");
  if (rewardsForm) {
    rewardsForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const phone = $("#rewardsPhone").value.replace(/\D/g, "");
      $("#rewardsMsg").textContent = phone.length >= 10 ? "You're signed up for Capri Rewards (demo). Nothing was submitted." : "Please enter a 10-digit phone number.";
    });
  }

  window.CapriOrder = {
    open(opts) {
      opts = opts || {};
      if (opts.category && CATS.some((c) => c.id === opts.category)) activeCat = opts.category;
      if (opts.mode) state.mode = opts.mode;
      openShell();
    },
    openCart: openCart,
    openItem(id) { openShell(); openItem(id); }
  };
  updateCounts();
})();


(function () {
  const root = document.documentElement;
  const header = document.getElementById("siteHeader");
  const rewards = document.getElementById("rewards");
  const menu = document.getElementById("menu");
  const dialogs = ["coShell", "coCart", "coModal"].map(function (id) { return document.getElementById(id); }).filter(Boolean);
  let queued = false;

  function measure() {
    if (header) root.style.setProperty("--capri-header-height", Math.ceil(header.getBoundingClientRect().height) + "px");
  }

  function update() {
    queued = false;
    const open = dialogs.some(function (d) { return !d.hidden; });
    document.body.classList.toggle("co-dialog-open", open);
    const top = header ? header.getBoundingClientRect().bottom : 0;
    const away = [rewards, menu].some(function (section) {
      if (!section) return false;
      const r = section.getBoundingClientRect();
      return r.bottom > top && r.top < window.innerHeight - 54;
    });
    document.body.classList.toggle("concierge-away", away);
  }

  function schedule() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  }

  function alignInitialHash() {
    const id = location.hash.slice(1);
    if (!["rewards", "capri-rewards", "gift-cards", "menu"].includes(id)) return;
    if (dialogs.some(function (d) { return !d.hidden; })) return;
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: "instant", block: "start" });
    measure();
    update();
  }

  measure();
  update();
  if ("ResizeObserver" in window && header) {
    new ResizeObserver(function () { measure(); schedule(); }).observe(header);
  }
  const observer = new MutationObserver(update);
  dialogs.forEach(function (d) { observer.observe(d, { attributes: true, attributeFilter: ["hidden"] }); });
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", function () { measure(); schedule(); });
  let userMoved = false;
  ["wheel", "touchstart", "keydown", "pointerdown"].forEach(function (name) {
    window.addEventListener(name, function () { userMoved = true; }, { passive: true, once: true });
  });
  window.addEventListener("load", function () {
    measure();
    if (!userMoved) alignInitialHash();
    update();
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      measure();
      if (!userMoved) alignInitialHash();
    });
  }
})();
