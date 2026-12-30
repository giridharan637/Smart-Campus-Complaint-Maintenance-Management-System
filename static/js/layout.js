/* ==========================================================
   Smart Campus Ops — Dashboard Shell Interactions
   ========================================================== */

(function (C) {
  function initSidebar() {
    const body = document.body;
    const saved = localStorage.getItem("sc_sidebar_collapsed");
    if (saved === "1" && window.innerWidth > 992) {
      body.classList.add("sidebar-collapsed");
    }

    const collapseBtn = document.getElementById("sidebar-collapse-btn");
    const expandBtn = document.getElementById("sidebar-expand-btn");
    const mobileBtn = document.getElementById("mobile-menu-btn");
    const backdrop = document.getElementById("sidebar-backdrop");

    if (collapseBtn) {
      collapseBtn.addEventListener("click", () => {
        body.classList.add("sidebar-collapsed");
        localStorage.setItem("sc_sidebar_collapsed", "1");
      });
    }
    if (expandBtn) {
      expandBtn.addEventListener("click", () => {
        body.classList.remove("sidebar-collapsed");
        localStorage.setItem("sc_sidebar_collapsed", "0");
      });
    }
    if (mobileBtn) {
      mobileBtn.addEventListener("click", () => {
        body.classList.add("mobile-sidebar-open");
        backdrop && backdrop.classList.add("show");
      });
    }
    if (backdrop) {
      backdrop.addEventListener("click", () => {
        body.classList.remove("mobile-sidebar-open");
        backdrop.classList.remove("show");
      });
    }
  }

  function initPopovers() {
    const pairs = [
      ["notif-btn", "notif-popover"],
      ["user-menu-btn", "user-popover"],
    ];

    function closeAll() {
      pairs.forEach(([_, popId]) => {
        const pop = document.getElementById(popId);
        if (pop) pop.classList.remove("show");
      });
    }

    pairs.forEach(([btnId, popId]) => {
      const btn = document.getElementById(btnId);
      const pop = document.getElementById(popId);
      if (!btn || !pop) return;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const wasOpen = pop.classList.contains("show");
        closeAll();
        if (!wasOpen) {
          pop.classList.add("show");
          if (popId === "notif-popover") loadNotificationsPopover();
        }
      });
      pop.addEventListener("click", (e) => e.stopPropagation());
    });

    document.addEventListener("click", closeAll);
  }

  async function loadNotificationsPopover() {
    const list = document.getElementById("notif-popover-list");
    if (!list) return;
    try {
      const data = await C.api("/api/notifications?limit=8");
      const items = data.notifications || [];
      if (!items.length) {
        list.innerHTML = `<div class="p-3 text-center text-muted" style="font-size:0.82rem;">No recent activity yet.</div>`;
        return;
      }
      list.innerHTML = items
        .map(
          (n) => `
          <button type="button" class="popover-item" ${n.complaint_id ? `onclick="Campus.openComplaintDetail(${n.complaint_id})"` : ""}>
            <div class="timeline-dot role-${C.escapeHtml(n.actor_role)}" style="width:28px;height:28px;border-radius:8px;">
              <i data-lucide="bell" style="width:14px;height:14px;"></i>
            </div>
            <div style="min-width:0;flex:1;">
              <div style="font-weight:600;font-size:0.8rem;">${C.escapeHtml(n.action)}</div>
              <div style="font-size:0.75rem;color:#64748B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${C.escapeHtml(n.ticket_code ? n.ticket_code + " · " : "")}${C.escapeHtml(n.details)}</div>
              <div style="font-size:0.69rem;color:#94A3B8;margin-top:2px;">${C.timeAgo(n.created_at)}</div>
            </div>
          </button>`
        )
        .join("");
      C.refreshIcons();
    } catch (_e) {
      list.innerHTML = `<div class="p-3 text-center text-danger" style="font-size:0.8rem;">Failed to load notifications.</div>`;
    }
  }

  function initGlobalSearch() {
    const input = document.getElementById("topbar-search-input");
    if (!input) return;
    input.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const q = input.value.trim();
      const role = document.body.dataset.role;
      const target =
        role === "admin" ? "/admin/complaints" : role === "staff" ? "/staff/tasks" : "/student/complaints";
      window.location.href = q ? `${target}?search=${encodeURIComponent(q)}` : target;
    });
  }

  function initSwitchRole() {
    document.querySelectorAll("[data-switch-role]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const role = btn.getAttribute("data-switch-role");
        try {
          const data = await C.api("/api/auth/demo-login", {
            method: "POST",
            body: { role },
          });
          C.toast(data.message, "success");
          window.location.href = data.redirect_url;
        } catch (err) {
          C.toast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-logout]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const data = await C.api("/api/auth/logout", { method: "POST" });
          window.location.href = data.redirect_url || "/login";
        } catch (_e) {
          window.location.href = "/logout";
        }
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!document.body.classList.contains("app-body")) return;
    initSidebar();
    initPopovers();
    initGlobalSearch();
    initSwitchRole();
  });
})(window.Campus);
