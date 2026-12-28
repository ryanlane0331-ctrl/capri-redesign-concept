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
});
