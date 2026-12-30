/* ==========================================================
   Smart Campus Ops — Maintenance Staff Workspace Module
   ========================================================== */

(function (C) {
  let charts = {};

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function renderTaskCard(c) {
    return `
      <div class="entity-card priority-border-${C.escapeHtml(c.priority)}">
        <div class="d-flex align-items-center justify-content-between gap-2 flex-wrap">
          <div class="d-flex align-items-center gap-2">
            <span class="ticket-code">${C.escapeHtml(c.ticket_code)}</span>
            ${C.priorityBadge(c.priority)}
          </div>
          ${C.statusBadge(c.status)}
        </div>
        <div>
          <h4 style="font-family:var(--font-display);font-size:1rem;font-weight:700;margin:0 0 4px;">${C.escapeHtml(c.title)}</h4>
          <p style="font-size:0.83rem;color:#64748B;margin:0;line-height:1.45;">${C.escapeHtml(c.description.slice(0, 130))}${c.description.length > 130 ? "…" : ""}</p>
        </div>
        <div class="d-flex flex-wrap gap-3" style="font-size:0.78rem;color:#475569;">
          <span><i data-lucide="map-pin" style="width:13px;height:13px;"></i> ${C.escapeHtml(c.building)}, ${C.escapeHtml(c.room_number)}</span>
          <span><i data-lucide="tag" style="width:13px;height:13px;"></i> ${C.escapeHtml(c.category_name)}</span>
          <span><i data-lucide="clock" style="width:13px;height:13px;"></i> ${C.timeAgo(c.updated_at)}</span>
        </div>
        <div class="d-flex flex-wrap gap-2 mt-auto pt-2 border-top">
          ${
            c.status === "Assigned" && !c.accepted_at
              ? `<button type="button" class="btn-accent btn-xs" onclick="StaffPortal.acceptTask(${c.id})">
                  <i data-lucide="check" style="width:13px;height:13px;"></i> Accept Task
                </button>`
              : ""
          }
          ${
            c.status === "Assigned"
              ? `<button type="button" class="btn-glass btn-xs" onclick="StaffPortal.startTask(${c.id})">
                  <i data-lucide="play" style="width:13px;height:13px;"></i> Start Work
                </button>`
              : ""
          }
          <button type="button" class="btn-glass btn-xs ms-auto" onclick="Campus.openComplaintDetail(${c.id})">
            <i data-lucide="eye" style="width:13px;height:13px;"></i> Details & Update
          </button>
        </div>
      </div>`;
  }

  async function initDashboard() {
    try {
      const [stats, breakdown, listData] = await Promise.all([
        C.api("/api/stats"),
        C.api("/api/staff/stats"),
        C.api("/api/complaints?per_page=8&sort=priority"),
      ]);

      C.animateNumber(document.getElementById("kpi-assigned"), stats.assigned);
      C.animateNumber(document.getElementById("kpi-new"), stats.new_assigned);
      C.animateNumber(document.getElementById("kpi-progress"), stats.in_progress);
      C.animateNumber(document.getElementById("kpi-resolved"), stats.resolved);

      const navBadge = document.getElementById("nav-task-badge");
      if (navBadge) {
        const activeCount = stats.assigned + stats.in_progress;
        navBadge.textContent = activeCount;
        navBadge.style.display = activeCount > 0 ? "inline-flex" : "none";
      }

      const openTasks = (listData.complaints || []).filter((c) => c.status !== "Resolved");
      const wrap = document.getElementById("staff-priority-cards");
      if (wrap) {
        wrap.innerHTML = openTasks.length
          ? openTasks.slice(0, 4).map(renderTaskCard).join("")
          : `<div class="glass-panel text-center py-4" style="grid-column:1/-1;">
              <div class="empty-state py-2">
                <div class="empty-icon"><i data-lucide="check-check"></i></div>
                <h4>All clear!</h4>
                <p class="mb-0">No pending maintenance tasks assigned right now.</p>
              </div>
            </div>`;
        C.refreshIcons();
      }

      renderStaffMiniChart(breakdown);
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  function renderStaffMiniChart(breakdown) {
    const el = document.getElementById("chart-staff-status");
    if (!el || typeof Chart === "undefined") return;
    destroyChart("status");
    charts.status = new Chart(el, {
      type: "doughnut",
      data: {
        labels: Object.keys(breakdown.by_status),
        datasets: [
          {
            data: Object.values(breakdown.by_status),
            backgroundColor: ["#9270FF", "#F59E0B", "#14B8A6"],
            borderWidth: 2,
            borderColor: "#fff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "66%",
        plugins: { legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 10 } } },
      },
    });
  }

  // ---------------- TASKS PAGE ----------------
  let reloadTasksFn = null;

  async function initTasksPage() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("search")) document.getElementById("filter-search").value = urlParams.get("search");

    const reload = async () => {
      const params = new URLSearchParams({
        per_page: "30",
        search: document.getElementById("filter-search").value.trim(),
        status: document.getElementById("filter-status").value,
        priority: document.getElementById("filter-priority").value,
        sort: document.getElementById("filter-sort").value,
      });

      const grid = document.getElementById("staff-tasks-grid");
      grid.innerHTML = `<div class="glass-panel" style="grid-column:1/-1;"><div class="skeleton my-2"></div><div class="skeleton my-2"></div></div>`;

      try {
        const data = await C.api(`/api/complaints?${params.toString()}`);
        const items = data.complaints || [];
        document.getElementById("tasks-count-label").textContent = `${items.length} task${items.length === 1 ? "" : "s"}`;

        grid.innerHTML = items.length
          ? items.map(renderTaskCard).join("")
          : `<div class="glass-panel" style="grid-column:1/-1;">
              <div class="empty-state">
                <div class="empty-icon"><i data-lucide="clipboard-check"></i></div>
                <h4>No tasks found</h4>
                <p>No assigned tasks match your current filters.</p>
              </div>
            </div>`;
        C.refreshIcons();
      } catch (err) {
        C.toast(err.message, "error");
      }
    };

    reloadTasksFn = reload;
    ["filter-status", "filter-priority", "filter-sort"].forEach((id) =>
      document.getElementById(id).addEventListener("change", reload)
    );
    let t;
    document.getElementById("filter-search").addEventListener("input", () => {
      clearTimeout(t);
      t = setTimeout(reload, 260);
    });

    C.setComplaintChangeListener(reload);
    await reload();
  }

  async function acceptTask(id) {
    try {
      const res = await C.api(`/api/complaints/${id}/accept`, { method: "POST" });
      C.toast(res.message, "success");
      refreshCurrentPage();
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  async function startTask(id) {
    try {
      const res = await C.api(`/api/complaints/${id}/status`, {
        method: "POST",
        body: { status: "In Progress", note: "Started maintenance work on-site." },
      });
      C.toast(res.message, "success");
      refreshCurrentPage();
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  function refreshCurrentPage() {
    const page = document.body.dataset.page;
    if (page === "dashboard") initDashboard();
    if (page === "tasks" && reloadTasksFn) reloadTasksFn();
  }

  // ---------------- HISTORY PAGE ----------------
  async function initHistoryPage() {
    try {
      const [stats, breakdown, data] = await Promise.all([
        C.api("/api/stats"),
        C.api("/api/staff/stats"),
        C.api("/api/complaints?status=Resolved&per_page=30&sort=updated"),
      ]);

      C.animateNumber(document.getElementById("hist-completed"), breakdown.completed_count);
      C.animateNumber(document.getElementById("hist-rate"), stats.resolution_rate, "%");
      C.animateNumber(document.getElementById("hist-avg-hrs"), breakdown.avg_resolution_hours, "h");

      const tbody = document.getElementById("staff-history-body");
      const items = data.complaints || [];
      tbody.innerHTML = items.length
        ? items
            .map(
              (c) => `
              <tr style="cursor:pointer;" onclick="Campus.openComplaintDetail(${c.id})">
                <td><span class="ticket-code">${C.escapeHtml(c.ticket_code)}</span></td>
                <td>
                  <span class="cell-title">${C.escapeHtml(c.title)}</span>
                  <span class="cell-sub">${C.escapeHtml(c.building)}, ${C.escapeHtml(c.room_number)}</span>
                </td>
                <td>${C.priorityBadge(c.priority)}</td>
                <td style="font-size:0.82rem;color:#475569;max-width:260px;">${C.escapeHtml(c.resolution_note || "Resolved")}</td>
                <td class="text-muted" style="font-size:0.8rem;">${C.formatDate(c.resolved_at)}</td>
              </tr>`
            )
            .join("")
        : `<tr><td colspan="5"><div class="empty-state"><p class="mb-0">No completed tasks yet.</p></div></td></tr>`;

      const catChartEl = document.getElementById("chart-staff-category");
      if (catChartEl && typeof Chart !== "undefined") {
        destroyChart("cat");
        charts.cat = new Chart(catChartEl, {
          type: "bar",
          data: {
            labels: Object.keys(breakdown.by_category),
            datasets: [
              {
                label: "Tasks",
                data: Object.values(breakdown.by_category),
                backgroundColor: "rgba(13,148,136,0.82)",
                borderRadius: 8,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: { beginAtZero: true, ticks: { stepSize: 1 }, grid: { color: "rgba(15,23,42,0.05)" } },
              x: { grid: { display: false } },
            },
          },
        });
      }
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  async function initProfilePage() {
    try {
      const [stats, breakdown] = await Promise.all([
        C.api("/api/stats"),
        C.api("/api/staff/stats"),
      ]);
      C.animateNumber(document.getElementById("prof-assigned"), stats.total);
      C.animateNumber(document.getElementById("prof-progress"), stats.in_progress);
      C.animateNumber(document.getElementById("prof-resolved"), stats.resolved);
      C.animateNumber(document.getElementById("prof-avg"), breakdown.avg_resolution_hours, "h");
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  window.StaffPortal = { acceptTask, startTask };

  document.addEventListener("DOMContentLoaded", () => {
    if (document.body.dataset.role !== "staff") return;
    const page = document.body.dataset.page;
    C.setComplaintChangeListener(refreshCurrentPage);
    if (page === "dashboard") initDashboard();
    if (page === "tasks") initTasksPage();
    if (page === "history") initHistoryPage();
    if (page === "profile") initProfilePage();
  });
})(window.Campus);
