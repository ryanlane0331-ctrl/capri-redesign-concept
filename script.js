document.addEventListener("DOMContentLoaded", () => {
  // Dismissible concept preview banner
  const banner = document.getElementById("previewBanner");
  const closeBtn = document.getElementById("closeBanner");
  if (banner && closeBtn) {
    closeBtn.addEventListener("click", () => {
      banner.style.display = "none";
    });
  }

  // Mobile nav toggle
  const navToggle = document.getElementById("navToggle");
  const navMobile = document.getElementById("navMobile");
  if (navToggle && navMobile) {
    navToggle.addEventListener("click", () => {
      const isOpen = !navMobile.hidden;
      navMobile.hidden = isOpen;
      navToggle.setAttribute("aria-expanded", String(!isOpen));
    });
    navMobile.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navMobile.hidden = true;
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Menu category tabs
  const tabs = document.querySelectorAll(".menu-tab");
  const panels = document.querySelectorAll(".menu-panel");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.getAttribute("data-tab");
      tabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", String(active));
      });
      panels.forEach((p) => {
        const match = p.getAttribute("data-panel") === target;
        p.classList.toggle("is-active", match);
        p.hidden = !match;
      });
    });
  });

  const ORDER_URL = "https://www.toasttab.com/local/order/capri-restaurant-6480-e-riverside-blvd";
  const GIFT_URL = "https://www.toasttab.com/capri-restaurant-6480-e-riverside-blvd/giftcards";
  const REWARDS_URL = "https://www.toasttab.com/capri-restaurant-6480-e-riverside-blvd/rewardsSignup";
  const MAPS_URL = "https://www.google.com/maps/search/?api=1&query=6480+East+Riverside+Boulevard,+Loves+Park,+IL+61111";

  const catalog = {
    pizzas: {
      label: "Signature Pizzas",
      items: [
        { id: "roman", name: "The Famous Roman Pizza", price: 39.99, note: "14 x 14 square stuffed pizza. 24 hour notice." },
        { id: "large", name: "Large Pizza (14 inch)", price: 16.50, note: "Homemade sugo and mozzarella." },
        { id: "small", name: "Small Pizza (12 inch)", price: 14.50, note: "Crisp, bubbling, made to order." },
        { id: "baby", name: "Baby Pizza (7 inch)", price: 7.50, note: "Personal-sized Capri classic." },
        { id: "pizza-salad", name: "Pizza & Salad Special", price: 30.00, note: "One-topping pizza with a family-style salad." }
      ]
    },
    pastas: {
      label: "Homemade Pastas",
      items: [
        { id: "pasta-fest", name: "Pasta Fest", price: 23.50, note: "Two pastas, meatball, salad, and breads." },
        { id: "parm", name: "Chicken Parmesan", price: 22.25, note: "Baked with mozzarella and sugo over mostaccioli." },
        { id: "combo", name: "Capri Combo", price: 17.25, note: "Chicken Parmesan and three-cheese lasagna." },
        { id: "lasagna", name: "Three-Cheese Lasagna", price: 17.50, note: "Homemade lasagna." },
        { id: "rigatoni", name: "Rigatoni Burratini", price: 18.75, note: "House pasta." },
        { id: "salsiccia", name: "Mostaccioli Salsiccia", price: 18.25, note: "House pasta." },
        { id: "madeleine", name: "Madeleine's Pasta", price: 18.75, note: "House pasta." },
        { id: "pesto", name: "Sausage Pesto", price: 18.75, note: "House pasta." }
      ]
    },
    classics: {
      label: "Classics & Sandwiches",
      items: [
        { id: "goat", name: "Baked Goat Cheese", price: 9.50, note: "Appetizer." },
        { id: "burrata", name: "Fresh Burrata", price: 9.75, note: "Appetizer." },
        { id: "sausage-peppers", name: "Sausage & Peppers", price: 9.75, note: "Appetizer." },
        { id: "oil", name: "House Oil Mix & Bread", price: 5.00, note: "Starter." },
        { id: "special-salad", name: "Capri Special Salad (Large)", price: 12.75, note: "Salad." },
        { id: "berry", name: "Berry Salad (Large)", price: 14.75, note: "Salad." },
        { id: "beef-sausage", name: "Italian Beef & Sausage Combo", price: 12.75, note: "Sandwich." },
        { id: "beef", name: "Italian Beef Sandwich", price: 11.75, note: "Sandwich." },
        { id: "parm-sand", name: "Chicken Parmesan Sandwich", price: 14.25, note: "Sandwich." },
        { id: "meatball", name: "Meatball Sandwich", price: 11.75, note: "Sandwich." }
      ]
    },
    family: {
      label: "Carryout Family Meals",
      items: [
        { id: "smith", name: "Smith Family Meal", price: 150, note: "Feeds 10 guests." },
        { id: "casazza", name: "Casazza Family Meal", price: 260, note: "Feeds 15 guests." },
        { id: "grisanzio", name: "Grisanzio Family Meal", price: 350, note: "Feeds 20 guests." }
      ]
    },
    desserts: {
      label: "Desserts",
      items: [
        { id: "tiramisu", name: "Homemade Tiramisu", price: 5.25, note: "Dessert." },
        { id: "cannoli", name: "Sicilian Cannoli", price: 5.25, note: "Dessert." }
      ]
    }
  };

  const cart = new Map();
  let activeCat = "pizzas";
  const drawer = document.getElementById("orderDrawer");
  const overlay = document.getElementById("orderOverlay");
  const catsEl = document.getElementById("orderCats");
  const itemsEl = document.getElementById("orderItems");
  const cartEl = document.getElementById("orderCart");
  const subtotalEl = document.getElementById("orderSubtotal");
  const modeNote = document.getElementById("orderModeNote");

  function money(n) { return "$" + n.toFixed(2); }
  function findItem(id) {
    for (const cat of Object.values(catalog)) {
      const hit = cat.items.find((item) => item.id === id);
      if (hit) return hit;
    }
    return null;
  }

  function renderCats() {
    catsEl.innerHTML = "";
    Object.entries(catalog).forEach(([key, cat]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = cat.label;
      b.className = key === activeCat ? "is-active" : "";
      b.addEventListener("click", () => { activeCat = key; renderCats(); renderItems(); });
      catsEl.appendChild(b);
    });
  }

  function renderItems() {
    itemsEl.innerHTML = "";
    catalog[activeCat].items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "order-item";
      row.innerHTML = "<div><h3></h3><p></p><div class='order-item__price'></div></div>";
      row.querySelector("h3").textContent = item.name;
      row.querySelector("p").textContent = item.note;
      row.querySelector(".order-item__price").textContent = money(item.price);
      const add = document.createElement("button");
      add.type = "button";
      add.textContent = "Add";
      add.addEventListener("click", () => addItem(item.id));
      row.appendChild(add);
      itemsEl.appendChild(row);
    });
  }

  function renderCart() {
    cartEl.innerHTML = "";
    let subtotal = 0;
    if (cart.size === 0) {
      const empty = document.createElement("p");
      empty.className = "cart-empty";
      empty.textContent = "Your order is empty. Add a pizza, pasta, or family meal.";
      cartEl.appendChild(empty);
    }
    cart.forEach((qty, id) => {
      const item = findItem(id);
      if (!item) return;
      subtotal += item.price * qty;
      const line = document.createElement("div");
      line.className = "cart-line";
      const name = document.createElement("span");
      name.textContent = item.name;
      const qtyBox = document.createElement("span");
      qtyBox.className = "qty";
      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "-";
      minus.setAttribute("aria-label", "Remove one " + item.name);
      minus.addEventListener("click", () => changeQty(id, -1));
      const count = document.createElement("span");
      count.textContent = String(qty);
      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.setAttribute("aria-label", "Add one " + item.name);
      plus.addEventListener("click", () => changeQty(id, 1));
      qtyBox.append(minus, count, plus);
      const price = document.createElement("strong");
      price.textContent = money(item.price * qty);
      line.append(name, qtyBox, price);
      cartEl.appendChild(line);
    });
    subtotalEl.textContent = money(subtotal);
  }

  function addItem(id) {
    cart.set(id, (cart.get(id) || 0) + 1);
    renderCart();
  }
  function changeQty(id, delta) {
    const next = (cart.get(id) || 0) + delta;
    if (next <= 0) cart.delete(id);
    else cart.set(id, next);
    renderCart();
  }

  function openOrder(cat) {
    if (cat && catalog[cat]) activeCat = cat;
    renderCats();
    renderItems();
    renderCart();
    drawer.hidden = false;
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    closeChat();
  }
  function closeOrder() {
    drawer.hidden = true;
    overlay.hidden = true;
    document.body.style.overflow = "";
  }

  document.querySelectorAll("[data-order-open]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      openOrder();
    });
  });
  document.getElementById("orderClose").addEventListener("click", closeOrder);
  overlay.addEventListener("click", closeOrder);
  document.querySelectorAll(".order-mode__btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".order-mode__btn").forEach((b) => b.classList.toggle("is-active", b === btn));
      modeNote.textContent = btn.dataset.mode === "dinein"
        ? "Dine-in is at 6480 East Riverside Boulevard. For a table or a larger party, call (815) 965-6341. Online checkout on Toast is for pickup."
        : "Pickup from 6480 East Riverside Boulevard, Loves Park. Toast usually quotes about 30 to 35 minutes.";
    });
  });

  document.querySelectorAll(".menu-card, .menu-feature-banner").forEach((card) => {
    const title = card.querySelector("h3");
    if (!title) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "menu-add";
    btn.textContent = "Add to Order";
    btn.addEventListener("click", () => {
      const name = title.textContent.toLowerCase();
      let cat = "classics";
      if (name.includes("pizza") || name.includes("roman")) cat = "pizzas";
      else if (name.includes("pasta") || name.includes("lasagna") || name.includes("parmesan") || name.includes("rigatoni") || name.includes("mostaccioli") || name.includes("pesto") || name.includes("combo")) cat = "pastas";
      else if (name.includes("tiramisu") || name.includes("cannoli")) cat = "desserts";
      openOrder(cat);
      const match = Object.values(catalog).flatMap((c) => c.items).find((item) => {
        const a = item.name.toLowerCase().replace(/[^a-z0-9]+/g, " ");
        const b = name.replace(/[^a-z0-9]+/g, " ");
        return a.includes(b.slice(0, 12)) || b.includes(a.slice(0, 12));
      });
      if (match) addItem(match.id);
    });
    card.appendChild(btn);
  });

  const chatPanel = document.getElementById("chatPanel");
  const chatLauncher = document.getElementById("chatLauncher");
  const chatLog = document.getElementById("chatLog");
  const chatForm = document.getElementById("chatForm");
  const chatInput = document.getElementById("chatInput");

  function closeChat() {
    chatPanel.hidden = true;
    chatLauncher.setAttribute("aria-expanded", "false");
  }
  function openChat() {
    chatPanel.hidden = false;
    chatLauncher.setAttribute("aria-expanded", "true");
    if (!chatLog.dataset.started) {
      chatLog.dataset.started = "1";
      addBot("Hi, I'm Capri Concierge. Ask me about hours, the menu, family meals, or ordering. What can I help with?");
    }
    chatInput.focus();
  }

  function addUser(text) {
    const div = document.createElement("div");
    div.className = "chat-bubble chat-bubble--user";
    div.textContent = text;
    chatLog.appendChild(div);
    chatLog.scrollTop = chatLog.scrollHeight;
  }
  function addBot(text, actions) {
    const div = document.createElement("div");
    div.className = "chat-bubble chat-bubble--bot";
    div.innerHTML = text;
    if (actions && actions.length) {
      const wrap = document.createElement("div");
      wrap.className = "chat-actions";
      actions.forEach((action) => {
        if (action.href) {
          const a = document.createElement("a");
          a.href = action.href;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = action.label;
          wrap.appendChild(a);
        } else {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = action.label;
          b.addEventListener("click", action.onClick);
          wrap.appendChild(b);
        }
      });
      div.appendChild(wrap);
    }
    chatLog.appendChild(div);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  const replies = {
    hours: () => addBot("Capri is closed on Mondays. We're open Tuesday through Sunday, 4:00 PM to 9:00 PM."),
    location: () => addBot("We're at 6480 East Riverside Boulevard, Loves Park, IL 61111. Phone: <a href='tel:+18159656341'>(815) 965-6341</a>.", [
      { label: "Open Google Maps", href: MAPS_URL }
    ]),
    bestsellers: () => addBot("Guest favorites include the Capri Signature Pizza, homemade lasagna, Chicken Parmigiana, homemade meatballs, fresh Italian beef, and tiramisu.", [
      { label: "See the menu", onClick: () => { closeChat(); document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" }); } },
      { label: "Start an order", onClick: () => openOrder("pizzas") }
    ]),
    family: () => addBot("Carryout group meals: Smith Family Meal $150 (feeds 10), Casazza Family Meal $260 (feeds 15), and Grisanzio Family Meal $350 (feeds 20).", [
      { label: "Add a family meal", onClick: () => openOrder("family") }
    ]),
    order: () => addBot("You can build an order right here on the page, then finish checkout on Capri's Toast ordering page.", [
      { label: "Open ordering", onClick: () => openOrder() },
      { label: "Toast ordering", href: ORDER_URL }
    ]),
    rewards: () => addBot("Capri Rewards and eGift Cards are handled by Toast.", [
      { label: "Join Rewards", href: REWARDS_URL },
      { label: "Send a gift card", href: GIFT_URL },
      { label: "Order online", onClick: () => openOrder() }
    ]),
    story: () => addBot("The Grisanzio family has run Capri since 1963. Guests rate it 4.4 stars across 1,500+ Google reviews. For larger parties, call <a href='tel:+18159656341'>(815) 965-6341</a>.")
  };

  function intentFrom(text) {
    const q = text.toLowerCase();
    if (/hour|open|close|monday|tuesday|when/.test(q)) return "hours";
    if (/where|location|address|direction|map|park|phone|call/.test(q)) return "location";
    if (/best|favorite|recommend|lasagna|pizza|meatball|tiramisu|popular/.test(q)) return "bestsellers";
    if (/family|cater|group|smith|casazza|grisanzio|party/.test(q)) return "family";
    if (/gift|reward|loyalty/.test(q)) return "rewards";
    if (/order|pickup|delivery|toast|menu/.test(q)) return "order";
    if (/story|history|since|1963|reserv|table|grisanzio family/.test(q)) return "story";
    return null;
  }

  function answer(intent) {
    if (intent && replies[intent]) replies[intent]();
    else addBot("I can help with hours, location, best sellers, family meals, ordering, gift cards, rewards, or reservations. Tap a button below, or call (815) 965-6341.");
  }

  chatLauncher.addEventListener("click", () => {
    if (chatPanel.hidden) openChat();
    else closeChat();
  });
  document.getElementById("chatClose").addEventListener("click", closeChat);
  document.getElementById("chatQuick").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-intent]");
    if (!btn) return;
    addUser(btn.textContent.trim());
    answer(btn.dataset.intent);
  });
  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    addUser(text);
    answer(intentFrom(text));
    chatInput.value = "";
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeOrder();
      closeChat();
    }
  });


  if (location.hash === "#chat") openChat();
  if (location.hash === "#order") openOrder("pizzas");
});
