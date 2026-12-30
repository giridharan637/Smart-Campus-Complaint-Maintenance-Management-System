/* ==========================================================
   Smart Campus Ops — Core API, Formatters, Toast & Modal Helpers
   ========================================================== */

window.Campus = window.Campus || {};

(function (C) {
  C.escapeHtml = function (str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  C.initials = function (name) {
    if (!name) return "U";
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("");
  };

  C.formatDate = function (iso) {
    if (!iso) return "—";
    const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  };

  C.formatDateTime = function (iso) {
    if (!iso) return "—";
    const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  C.timeAgo = function (iso) {
    if (!iso) return "";
    const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
    const secs = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    if (secs < 60) return "Just now";
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return C.formatDate(iso);
  };

  C.statusBadge = function (status) {
    const slug = String(status || "").toLowerCase().replace(/\s+/g, "-");
    return `<span class="status-pill status-${C.escapeHtml(slug)}"><span class="s-dot"></span>${C.escapeHtml(status)}</span>`;
  };

  C.priorityBadge = function (priority) {
    const slug = String(priority || "").toLowerCase();
    return `<span class="priority-pill priority-${C.escapeHtml(slug)}">${C.escapeHtml(priority)}</span>`;
  };

  C.refreshIcons = function () {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  };

  C.animateNumber = function (el, target, suffix = "") {
    if (!el) return;
    const isFloat = String(target).includes(".");
    const endVal = Number(target) || 0;
    const duration = 520;
    const start = performance.now();
    const from = 0;

    function tick(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = from + (endVal - from) * eased;
      el.textContent = (isFloat ? val.toFixed(1) : Math.round(val)) + suffix;
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  };

  C.api = async function (url, options = {}) {
    const opts = Object.assign({ credentials: "same-origin" }, options);
    const isFormData = opts.body instanceof FormData;
    opts.headers = Object.assign({}, opts.headers || {});
    if (opts.body && !isFormData && typeof opts.body === "object") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }

    const res = await fetch(url, opts);
    let data = null;
    try {
      data = await res.json();
    } catch (_e) {
      data = null;
    }

    if (!res.ok) {
      const msg = (data && data.error) || `Request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.payload = data;
      if (res.status === 401 && !url.includes("/api/auth/")) {
        window.location.href = "/login";
      }
      throw err;
    }
    return data;
  };

  C.toast = function (message, type = "info") {
    let wrap = document.getElementById("toast-container");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "toast-container";
      wrap.className = "toast-container";
      document.body.appendChild(wrap);
    }
    const item = document.createElement("div");
    item.className = `toast-item ${type}`;
    const iconName =
      type === "success" ? "check-circle-2" : type === "error" ? "alert-circle" : "info";
    item.innerHTML = `<i data-lucide="${iconName}" style="width:18px;height:18px;flex-shrink:0;"></i><span>${C.escapeHtml(message)}</span>`;
    wrap.appendChild(item);
    C.refreshIcons();

    setTimeout(() => {
      item.style.opacity = "0";
      item.style.transform = "translateX(20px)";
      item.style.transition = "all 200ms ease";
      setTimeout(() => item.remove(), 220);
    }, 3600);
  };

  let confirmCallback = null;
  C.confirm = function ({ title, message, confirmLabel = "Confirm", danger = false, onConfirm }) {
    const overlay = document.getElementById("confirm-modal-overlay");
    if (!overlay) return;
    document.getElementById("confirm-modal-title").textContent = title || "Confirm Action";
    document.getElementById("confirm-modal-message").textContent = message || "Are you sure?";
    const okBtn = document.getElementById("confirm-modal-ok");
    okBtn.textContent = confirmLabel;
    okBtn.className = danger ? "btn-danger-soft" : "btn-accent";
    confirmCallback = onConfirm || null;
    overlay.classList.add("show");
  };

  C.closeConfirm = function () {
    const overlay = document.getElementById("confirm-modal-overlay");
    if (overlay) overlay.classList.remove("show");
    confirmCallback = null;
  };

  C.openModal = function (id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("show");
  };

  C.closeModal = function (id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("show");
  };

  document.addEventListener("DOMContentLoaded", () => {
    const okBtn = document.getElementById("confirm-modal-ok");
    if (okBtn) {
      okBtn.addEventListener("click", async () => {
        const fn = confirmCallback;
        C.closeConfirm();
        if (typeof fn === "function") await fn();
      });
    }
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => C.closeModal(btn.getAttribute("data-close-modal")));
    });
    document.querySelectorAll(".modal-overlay").forEach((ov) => {
      ov.addEventListener("click", (e) => {
        if (e.target === ov) ov.classList.remove("show");
      });
    });
    C.refreshIcons();
  });
})(window.Campus);
