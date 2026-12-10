/**
 * FreePoE Embeddable Tooltip Widget (MIT License)
 * Original dark ARPG CSS styling — zero copyrighted game art or fonts.
 *
 * Usage on any site:
 *   <a href="https://your-freepoe-host/gems/lightning-arrow/" data-freepoe="gem:lightning-arrow">Lightning Arrow</a>
 *   <script src="https://your-freepoe-host/embed/freepoe-tooltips.js" defer></script>
 */
(function () {
  const scriptEl = document.currentScript;
  const baseUrl = scriptEl && scriptEl.src ? new URL(".", scriptEl.src).href : "/embed/";
  const dataUrl = baseUrl + "tooltips.json";

  const TYPE_COLORS = {
    gem: "#2bb8b0",
    unique: "#d97736",
    augment: "#9b7ce0",
    passive: "#e2b659",
  };

  let cachePromise = null;
  function loadTooltips() {
    if (!cachePromise) {
      cachePromise = fetch(dataUrl).then((r) => (r.ok ? r.json() : {}));
    }
    return cachePromise;
  }

  const tip = document.createElement("div");
  tip.setAttribute("role", "tooltip");
  Object.assign(tip.style, {
    position: "fixed",
    zIndex: "99999",
    pointerEvents: "none",
    display: "none",
    maxWidth: "340px",
    background: "#12141b",
    color: "#e7e4dc",
    border: "1px solid #4a3f28",
    borderRadius: "6px",
    padding: "10px 12px",
    boxShadow: "0 10px 28px rgba(0,0,0,0.65)",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    fontSize: "13px",
    lineHeight: "1.45",
  });

  function attach() {
    document.body.appendChild(tip);

    function positionTip(ev) {
      const pad = 14;
      const rect = tip.getBoundingClientRect();
      let left = ev.clientX + pad;
      let top = ev.clientY + pad;
      if (left + rect.width > window.innerWidth - 8) left = Math.max(8, ev.clientX - rect.width - pad);
      if (top + rect.height > window.innerHeight - 8) top = Math.max(8, ev.clientY - rect.height - pad);
      tip.style.left = left + "px";
      tip.style.top = top + "px";
    }

    document.addEventListener("mouseover", async (ev) => {
      const target = ev.target && ev.target.closest ? ev.target.closest("[data-freepoe]") : null;
      if (!target) return;
      const key = target.getAttribute("data-freepoe");
      if (!key) return;
      const data = await loadTooltips();
      const entry = data[key];
      if (!entry) return;

      const accent = TYPE_COLORS[entry.type] || "#d4af63";
      tip.innerHTML = "";

      const title = document.createElement("div");
      title.textContent = entry.name;
      Object.assign(title.style, { fontWeight: "700", fontSize: "14px", color: accent, marginBottom: "2px" });
      tip.appendChild(title);

      const sub = document.createElement("div");
      sub.textContent = entry.subtitle;
      Object.assign(sub.style, { fontSize: "11px", color: "#a29f95", marginBottom: "6px" });
      tip.appendChild(sub);

      for (const line of entry.lines || []) {
        const row = document.createElement("div");
        row.textContent = line;
        Object.assign(row.style, { color: "#8ca3d4", marginTop: "2px" });
        tip.appendChild(row);
      }

      const idEl = document.createElement("div");
      idEl.textContent = entry.id;
      Object.assign(idEl.style, {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "10px",
        color: "#6e6c66",
        marginTop: "6px",
        wordBreak: "break-all",
      });
      tip.appendChild(idEl);

      tip.style.display = "block";
      positionTip(ev);
    });

    document.addEventListener("mousemove", (ev) => {
      if (tip.style.display === "block") positionTip(ev);
    });

    document.addEventListener("mouseout", (ev) => {
      const target = ev.target && ev.target.closest ? ev.target.closest("[data-freepoe]") : null;
      if (target) tip.style.display = "none";
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attach);
  } else {
    attach();
  }
})();
