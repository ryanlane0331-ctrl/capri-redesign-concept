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

  const MAPS_URL = "https://www.google.com/maps/search/?api=1&query=6480+East+Riverside+Boulevard,+Loves+Park,+IL+61111";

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
          a.target = action.href.startsWith("#") || action.href.startsWith("tel:") ? "_self" : "_blank";
          if (a.target === "_blank") a.rel = "noopener noreferrer";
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
    bestsellers: () => addBot("Guest favorites include the Capri Signature Pizza, homemade lasagna, Chicken Parmigiana, homemade meatballs, fresh Italian beef, and tiramisu. You can add any of these to your cart right here on our website.", [
      { label: "See the menu", onClick: () => { closeChat(); document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" }); } },
      { label: "Start an order", onClick: () => { closeChat(); window.CapriOrder?.open(); } }
    ]),
    family: () => addBot("Carryout group meals: Smith Family Meal $150 (feeds 10), Casazza Family Meal $260 (feeds 15), and Grisanzio Family Meal $350 (feeds 20). Add family meals and pans to your cart online. For custom event catering, call <a href='tel:+18159656341'>(815) 965-6341</a>.", [
      { label: "Order family meals", onClick: () => { closeChat(); window.CapriOrder?.open({ category: "group-meals" }); } }
    ]),
    order: () => addBot("You can order right here on Capri's website. Browse the menu, choose your options, pick pickup or delivery and a time, and check out on this site.", [
      { label: "Start an order", onClick: () => { closeChat(); window.CapriOrder?.open(); } },
      { label: "View cart", onClick: () => { closeChat(); window.CapriOrder?.openCart(); } }
    ]),
    pickup: () => addBot("Choose Pickup when you order online, then pick up at 6480 East Riverside Boulevard. Pickup usually takes 30 to 35 minutes.", [
      { label: "Order pickup", onClick: () => { closeChat(); window.CapriOrder?.open({ mode: "pickup" }); } }
    ]),
    delivery: () => addBot("Capri offers delivery. Choose Delivery when you order online and enter your address.", [
      { label: "Order delivery", onClick: () => { closeChat(); window.CapriOrder?.open({ mode: "delivery" }); } }
    ]),
    rewards: () => addBot("Capri Rewards and Capri eGift Cards are part of our website. You can join rewards or add an eGift Card to your cart in the Rewards & Gift Cards section.", [
      { label: "Join Rewards", href: "#rewards" },
      { label: "Buy an eGift Card", href: "#gift-cards" }
    ]),
    story: () => addBot("The Grisanzio family has run Capri since 1963. Guests rate it 4.4 stars across 1,500+ Google reviews. For larger parties, call <a href='tel:+18159656341'>(815) 965-6341</a>.")
  };

  function intentFrom(text) {
    const q = text.toLowerCase();
    if (/hour|open|close|monday|tuesday|when/.test(q)) return "hours";
    if (/gift|reward|loyalty/.test(q)) return "rewards";
    if (/delivery|deliver/.test(q)) return "delivery";
    if (/family|cater|group|smith|casazza|grisanzio|party/.test(q)) return "family";
    if (/pickup|pick up|carryout|carry out|takeout|take out/.test(q)) return "pickup";
    if (/order|cart|checkout|check out|payment|pay\b/.test(q)) return "order";
    if (/where|location|address|direction|map|park|phone|call/.test(q)) return "location";
    if (/best|favorite|recommend|lasagna|pizza|meatball|tiramisu|popular/.test(q)) return "bestsellers";
    if (/menu/.test(q)) return "order";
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
      closeChat();
    }
  });


  if (location.hash === "#chat") openChat();
  if (location.hash === "#order") window.CapriOrder?.open();
});
