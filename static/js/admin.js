/* ==========================================================
   Smart Campus Ops — Admin Command Center Module
   ========================================================== */

(function (C) {
  const charts = {};

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function renderAdminCharts(analytics) {
    if (typeof Chart === "undefined") return;
    Chart.defaults.font.family = '"Inter", sans-serif';
    Chart.defaults.color = "#64748B";

    // Status Doughnut
    const statusEl = document.getElementById("chart-status");
    if (statusEl) {
      destroyChart("status");
      const labels = Object.keys(analytics.by_status);
      const values = Object.values(analytics.by_status);
      charts.status = new Chart(statusEl, {
        type: "doughnut",
        data: {
          labels,
          datasets: [
            {
              data: values,
              backgroundColor: ["#5B8CFF", "#9270FF", "#F59E0B", "#22C55E", "#F43F5E"],
              borderWidth: 2,
              borderColor: "#FFFFFF",
              hoverOffset: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "66%",
          plugins: {
            legend: { position: "bottom", labels: { boxWidth: 10, padding: 14, usePointStyle: true } },
          },
        },
      });
    }

    // Trend Line Chart
    const trendEl = document.getElementById("chart-trend");
    if (trendEl) {
      destroyChart("trend");
      charts.trend = new Chart(trendEl, {
        type: "line",
        data: {
          labels: analytics.trend.labels,
          datasets: [
            {
              label: "Submitted",
              data: analytics.trend.created,
              borderColor: "#9270FF",
              backgroundColor: "rgba(146,112,255,0.14)",
              fill: true,
              tension: 0.4,
              pointRadius: 3,
            },
            {
              label: "Resolved",
              data: analytics.trend.resolved,
              borderColor: "#22C55E",
              backgroundColor: "rgba(34,197,94,0.10)",
              fill: true,
              tension: 0.4,
              pointRadius: 3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: "top", labels: { usePointStyle: true, boxWidth: 8 } } },
          scales: {
            y: { beginAtZero: true, ticks: { stepSize: 1 }, grid: { color: "rgba(15,23,42,0.05)" } },
            x: { grid: { display: false } },
          },
        },
      });
    }

    // Category Bar Chart
    const catEl = document.getElementById("chart-category");
    if (catEl) {
      destroyChart("category");
      charts.category = new Chart(catEl, {
        type: "bar",
        data: {
          labels: Object.keys(analytics.by_category),
          datasets: [
            {
              label: "Complaints",
              data: Object.values(analytics.by_category),
              backgroundColor: "rgba(91,140,255,0.82)",
              hoverBackgroundColor: "#9270FF",
              borderRadius: 9,
              maxBarThickness: 42,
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

    // Staff Workload Stacked Bar
    const staffEl = document.getElementById("chart-workload");
    if (staffEl) {
      destroyChart("workload");
      const wl = analytics.staff_workload || [];
      charts.workload = new Chart(staffEl, {
        type: "bar",
        data: {
          labels: wl.map((w) => w.name.split(" ")[0]),
          datasets: [
            { label: "Assigned", data: wl.map((w) => w.assigned), backgroundColor: "#9270FF", borderRadius: 6 },
            { label: "In Progress", data: wl.map((w) => w.in_progress), backgroundColor: "#F59E0B", borderRadius: 6 },
            { label: "Resolved", data: wl.map((w) => w.resolved), backgroundColor: "#22C55E", borderRadius: 6 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: "top", labels: { usePointStyle: true, boxWidth: 8 } } },
          scales: {
            x: { stacked: true, grid: { display: false } },
            y: { stacked: true, beginAtZero: true, ticks: { stepSize: 1 }, grid: { color: "rgba(15,23,42,0.05)" } },
          },
        },
      });
    }

    // Buildings Hotspots Horizontal Bar
    const bldEl = document.getElementById("chart-buildings");
    if (bldEl) {
      destroyChart("buildings");
      charts.buildings = new Chart(bldEl, {
        type: "bar",
        data: {
          labels: Object.keys(analytics.by_building),
          datasets: [
            {
              label: "Tickets",
              data: Object.values(analytics.by_building),
              backgroundColor: "rgba(54,214,231,0.85)",
              borderRadius: 8,
            },
          ],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { beginAtZero: true, ticks: { stepSize: 1 }, grid: { color: "rgba(15,23,42,0.05)" } },
            y: { grid: { display: false } },
          },
        },
      });
    }

    // Priority Polar/Bar Chart
    const prioEl = document.getElementById("chart-priority");
    if (prioEl) {
      destroyChart("priority");
      const order = ["Low", "Medium", "High", "Critical"];
      charts.priority = new Chart(prioEl, {
        type: "doughnut",
        data: {
          labels: order,
          datasets: [
            {
              data: order.map((p) => analytics.by_priority[p] || 0),
              backgroundColor: ["#94A3B8", "#36D6E7", "#F59E0B", "#F43F5E"],
              borderWidth: 2,
              borderColor: "#fff",
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "60%",
          plugins: { legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 10 } } },
        },
      });
    }

    // Avg Resolution Time by Category
    const slaEl = document.getElementById("chart-sla");
    if (slaEl) {
      destroyChart("sla");
      const entries = Object.entries(analytics.avg_resolution_by_category || {});
      charts.sla = new Chart(slaEl, {
        type: "bar",
        data: {
          labels: entries.map((e) => e[0]),
          datasets: [
            {
              label: "Avg Hours",
              data: entries.map((e) => e[1]),
              backgroundColor: "rgba(146,112,255,0.8)",
              borderRadius: 8,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, grid: { color: "rgba(15,23,42,0.05)" } },
            x: { grid: { display: false } },
          },
        },
      });
    }
  }

  // ---------------- ADMIN DASHBOARD ----------------
  async function initDashboard() {
    try {
      const [stats, analytics, queue, activity] = await Promise.all([
        C.api("/api/stats"),
        C.api("/api/admin/analytics"),
        C.api("/api/complaints?per_page=6&sort=priority"),
        C.api("/api/admin/activity?per_page=7"),
      ]);

      C.animateNumber(document.getElementById("kpi-total"), stats.total);
      C.animateNumber(document.getElementById("kpi-pending"), stats.submitted);
      C.animateNumber(document.getElementById("kpi-assigned"), stats.assigned);
      C.animateNumber(document.getElementById("kpi-progress"), stats.in_progress);
      C.animateNumber(document.getElementById("kpi-resolved"), stats.resolved);
      C.animateNumber(document.getElementById("kpi-rejected"), stats.rejected);

      const badge = document.getElementById("nav-unassigned-badge");
      if (badge) {
        badge.textContent = stats.submitted;
        badge.style.display = stats.submitted > 0 ? "inline-flex" : "none";
      }

      renderAdminCharts(analytics);

      const tbody = document.getElementById("admin-priority-body");
      if (tbody) {
        const items = queue.complaints || [];
        tbody.innerHTML = items.length
          ? items
              .map(
                (c) => `
                <tr style="cursor:pointer;" onclick="Campus.openComplaintDetail(${c.id})">
                  <td><span class="ticket-code">${C.escapeHtml(c.ticket_code)}</span></td>
                  <td>
                    <span class="cell-title">${C.escapeHtml(c.title)}</span>
                    <span class="cell-sub">${C.escapeHtml(c.student_name)} · ${C.escapeHtml(c.building)}</span>
                  </td>
                  <td>${C.priorityBadge(c.priority)}</td>
                  <td>${C.statusBadge(c.status)}</td>
                  <td style="font-size:0.8rem;">${c.assigned_staff_name ? C.escapeHtml(c.assigned_staff_name) : '<span class="text-danger fw-semibold">Unassigned</span>'}</td>
                </tr>`
              )
              .join("")
          : `<tr><td colspan="5" class="text-center text-muted py-4">No complaints in queue.</td></tr>`;
      }

      const feed = document.getElementById("admin-recent-activity");
      if (feed) {
        const logs = activity.logs || [];
        feed.innerHTML = logs.length
          ? `<div class="timeline">${logs
              .map(
                (l) => `
                <div class="timeline-item" ${l.complaint_id ? `style="cursor:pointer;" onclick="Campus.openComplaintDetail(${l.complaint_id})"` : ""}>
                  <div class="timeline-dot role-${C.escapeHtml(l.actor_role)}">
                    <i data-lucide="activity" style="width:14px;height:14px;"></i>
                  </div>
                  <div class="timeline-body">
                    <div class="timeline-head">
                      <strong>${C.escapeHtml(l.action)} ${l.ticket_code ? `<span class="ticket-code ms-1" style="font-size:0.68rem;">${C.escapeHtml(l.ticket_code)}</span>` : ""}</strong>
                      <span class="timeline-time">${C.timeAgo(l.created_at)}</span>
                    </div>
                    <p class="timeline-detail">${C.escapeHtml(l.actor)} — ${C.escapeHtml(l.details)}</p>
                  </div>
                </div>`
              )
              .join("")}</div>`
          : `<p class="text-muted">No activity recorded yet.</p>`;
        C.refreshIcons();
      }
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  // ---------------- ALL COMPLAINTS MANAGEMENT ----------------
  let currentPage = 1;

  async function initComplaintsPage() {
    const meta = await C.api("/api/meta");
    const catSel = document.getElementById("filter-category");
    catSel.innerHTML =
      `<option value="all">All Categories</option>` +
      meta.categories.map((c) => `<option value="${c.id}">${C.escapeHtml(c.name)}</option>`).join("");

    const staffSel = document.getElementById("filter-staff");
    staffSel.innerHTML =
      `<option value="all">All Staff</option><option value="unassigned">Unassigned Only</option>` +
      (meta.staff || []).map((s) => `<option value="${s.id}">${C.escapeHtml(s.name)}</option>`).join("");

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("search")) document.getElementById("filter-search").value = urlParams.get("search");
    if (urlParams.get("status")) document.getElementById("filter-status").value = urlParams.get("status");
    if (urlParams.get("staff_id")) {
      const targetStaffId = urlParams.get("staff_id");
      if ([...staffSel.options].some((opt) => opt.value === targetStaffId)) {
        staffSel.value = targetStaffId;
      }
    }

    const reload = async (page = 1) => {
      currentPage = page;
      const params = new URLSearchParams({
        page: String(page),
        per_page: "10",
        search: document.getElementById("filter-search").value.trim(),
        status: document.getElementById("filter-status").value,
        priority: document.getElementById("filter-priority").value,
        category_id: catSel.value,
        staff_id: staffSel.value,
        sort: document.getElementById("filter-sort").value,
      });

      const tbody = document.getElementById("admin-complaints-body");
      tbody.innerHTML = `<tr><td colspan="7"><div class="skeleton my-2"></div><div class="skeleton my-2"></div></td></tr>`;

      try {
        const data = await C.api(`/api/complaints?${params.toString()}`);
        const items = data.complaints || [];
        const pg = data.pagination;
        document.getElementById("admin-total-label").textContent = `${pg.total} complaint${pg.total === 1 ? "" : "s"}`;

        if (!items.length) {
          tbody.innerHTML = `<tr><td colspan="7">
            <div class="empty-state">
              <div class="empty-icon"><i data-lucide="search-x"></i></div>
              <h4>No complaints match these filters</h4>
              <p>Reset filters to see all campus requests.</p>
            </div>
          </td></tr>`;
          document.getElementById("pagination-bar").innerHTML = "";
          C.refreshIcons();
          return;
        }

        tbody.innerHTML = items
          .map(
            (c) => `
            <tr>
              <td><span class="ticket-code">${C.escapeHtml(c.ticket_code)}</span></td>
              <td>
                <span class="cell-title">${C.escapeHtml(c.title)}</span>
                <span class="cell-sub">${C.escapeHtml(c.category_name)} · ${C.escapeHtml(c.building)}, ${C.escapeHtml(c.room_number)}</span>
              </td>
              <td>
                <span style="font-weight:500;">${C.escapeHtml(c.student_name)}</span>
                <span class="cell-sub">${C.formatDate(c.created_at)}</span>
              </td>
              <td>${C.priorityBadge(c.priority)}</td>
              <td>${C.statusBadge(c.status)}</td>
              <td style="font-size:0.82rem;">${c.assigned_staff_name ? C.escapeHtml(c.assigned_staff_name) : '<span class="badge rounded-pill text-bg-danger-subtle text-danger">Unassigned</span>'}</td>
              <td>
                <button type="button" class="btn-glass btn-xs" onclick="Campus.openComplaintDetail(${c.id})">
                  <i data-lucide="sliders-horizontal" style="width:13px;height:13px;"></i> Manage
                </button>
              </td>
            </tr>`
          )
          .join("");

        renderPagination(pg, reload);
        C.refreshIcons();
      } catch (err) {
        C.toast(err.message, "error");
      }
    };

    ["filter-status", "filter-priority", "filter-category", "filter-staff", "filter-sort"].forEach((id) => {
      document.getElementById(id).addEventListener("change", () => reload(1));
    });
    let t;
    document.getElementById("filter-search").addEventListener("input", () => {
      clearTimeout(t);
      t = setTimeout(() => reload(1), 260);
    });
    document.getElementById("filter-reset-btn").addEventListener("click", () => {
      document.getElementById("filter-search").value = "";
      document.getElementById("filter-status").value = "all";
      document.getElementById("filter-priority").value = "all";
      catSel.value = "all";
      staffSel.value = "all";
      document.getElementById("filter-sort").value = "newest";
      reload(1);
    });

    C.setComplaintChangeListener(() => reload(currentPage));
    await reload(1);
  }

  function renderPagination(pg, onPage) {
    const bar = document.getElementById("pagination-bar");
    if (!bar) return;
    bar.innerHTML = `
      <span>Page <strong>${pg.page}</strong> of <strong>${pg.total_pages}</strong> · ${pg.total} records</span>
      <div class="pagination-controls">
        <button class="btn-glass btn-xs" id="pg-prev" ${!pg.has_prev ? "disabled" : ""}>Previous</button>
        <button class="btn-glass btn-xs" id="pg-next" ${!pg.has_next ? "disabled" : ""}>Next</button>
      </div>`;
    const prev = document.getElementById("pg-prev");
    const next = document.getElementById("pg-next");
    if (prev && pg.has_prev) prev.addEventListener("click", () => onPage(pg.page - 1));
    if (next && pg.has_next) next.addEventListener("click", () => onPage(pg.page + 1));
  }

  let staffCache = {};
  let categoryCache = {};

  // ---------------- STAFF CRUD ----------------
  async function loadStaffCards() {
    const grid = document.getElementById("staff-cards-grid");
    if (!grid) return;
    try {
      const data = await C.api("/api/admin/staff");
      const staff = data.staff || [];
      staffCache = {};
      staff.forEach((s) => { staffCache[s.id] = s; });
      if (!staff.length) {
        grid.innerHTML = `<div class="glass-panel" style="grid-column:1/-1;">
          <div class="empty-state">
            <div class="empty-icon"><i data-lucide="users"></i></div>
            <h4>No maintenance staff registered</h4>
            <p class="mb-0">Add a maintenance staff member to start assigning campus work orders.</p>
          </div>
        </div>`;
        C.refreshIcons();
        return;
      }
      grid.innerHTML = staff
        .map(
          (s) => `
          <div class="entity-card">
            <div class="d-flex align-items-center gap-3">
              <div class="avatar-circle" style="width:46px;height:46px;font-size:0.95rem;">${C.escapeHtml(C.initials(s.name))}</div>
              <div style="min-width:0;flex:1;">
                <div style="font-weight:700;font-size:0.98rem;">${C.escapeHtml(s.name)}</div>
                <div class="cell-sub">${C.escapeHtml(s.specialty || "General Maintenance")}</div>
              </div>
              <span class="status-pill ${s.is_active ? "status-resolved" : "status-rejected"}">${s.is_active ? "Active" : "Inactive"}</span>
            </div>
            <div class="d-flex flex-column gap-1" style="font-size:0.82rem;color:#475569;">
              <span><i data-lucide="mail" style="width:13px;height:13px;"></i> ${C.escapeHtml(s.email)}</span>
              <span><i data-lucide="phone" style="width:13px;height:13px;"></i> ${C.escapeHtml(s.phone || "Not listed")}</span>
              <span><i data-lucide="building" style="width:13px;height:13px;"></i> ${C.escapeHtml(s.department)}</span>
            </div>
            <div class="d-flex gap-2">
              <div class="meta-tile flex-fill text-center">
                <small>Active</small><span>${s.active_tasks}</span>
              </div>
              <div class="meta-tile flex-fill text-center">
                <small>Resolved</small><span>${s.resolved_tasks}</span>
              </div>
            </div>
            <div class="d-flex justify-content-between align-items-center gap-2 pt-1">
              <a href="/admin/complaints?staff_id=${s.id}" class="btn-glass btn-xs">
                <i data-lucide="clipboard-list" style="width:13px;height:13px;"></i> View Tasks
              </a>
              <div class="d-flex gap-2">
                <button type="button" class="btn-glass btn-xs" onclick="AdminPortal.openStaffModal(${s.id})">
                  <i data-lucide="pencil" style="width:13px;height:13px;"></i> Edit
                </button>
                <button type="button" class="btn-danger-soft btn-xs" data-del-staff="${s.id}">
                  <i data-lucide="trash-2" style="width:13px;height:13px;"></i>
                </button>
              </div>
            </div>
          </div>`
        )
        .join("");
      grid.querySelectorAll("[data-del-staff]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = staffCache[btn.getAttribute("data-del-staff")];
          if (item) deleteStaff(item.id, item.name);
        });
      });
      C.refreshIcons();
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  function openStaffModal(staffId = null) {
    const staff = staffId ? staffCache[staffId] : null;
    document.getElementById("staff-modal-title").textContent = staff ? "Edit Technician" : "Add Maintenance Staff";
    document.getElementById("staff-id").value = staff ? staff.id : "";
    document.getElementById("staff-name").value = staff ? staff.name : "";
    document.getElementById("staff-email").value = staff ? staff.email : "";
    document.getElementById("staff-email").disabled = Boolean(staff);
    document.getElementById("staff-specialty").value = staff ? staff.specialty : "";
    document.getElementById("staff-department").value = staff ? staff.department : "Facilities Maintenance";
    document.getElementById("staff-phone").value = staff ? staff.phone : "";
    document.getElementById("staff-active").checked = staff ? Boolean(staff.is_active) : true;
    C.openModal("staff-form-modal");
  }

  function deleteStaff(id, name) {
    C.confirm({
      title: "Remove Staff Member",
      message: `Remove ${name} from the maintenance directory? Active tasks must be reassigned first.`,
      confirmLabel: "Remove",
      danger: true,
      onConfirm: async () => {
        try {
          const res = await C.api(`/api/admin/staff/${id}`, { method: "DELETE" });
          C.toast(res.message, "success");
          loadStaffCards();
        } catch (err) {
          C.toast(err.message, "error");
        }
      },
    });
  }

  async function initStaffPage() {
    await loadStaffCards();
    const form = document.getElementById("staff-form");
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const id = document.getElementById("staff-id").value;
        const payload = {
          name: document.getElementById("staff-name").value.trim(),
          email: document.getElementById("staff-email").value.trim(),
          specialty: document.getElementById("staff-specialty").value.trim(),
          department: document.getElementById("staff-department").value.trim(),
          phone: document.getElementById("staff-phone").value.trim(),
          is_active: document.getElementById("staff-active").checked,
        };
        try {
          const res = id
            ? await C.api(`/api/admin/staff/${id}`, { method: "PUT", body: payload })
            : await C.api("/api/admin/staff", { method: "POST", body: payload });
          C.toast(res.message, "success");
          C.closeModal("staff-form-modal");
          loadStaffCards();
        } catch (err) {
          C.toast(err.message, "error");
        }
      });
    }
  }

  // ---------------- CATEGORIES CRUD ----------------
  async function loadCategoriesGrid() {
    const grid = document.getElementById("categories-grid");
    if (!grid) return;
    try {
      const data = await C.api("/api/categories");
      const cats = data.categories || [];
      categoryCache = {};
      cats.forEach((cat) => { categoryCache[cat.id] = cat; });
      grid.innerHTML = cats
        .map(
          (cat) => `
          <div class="entity-card">
            <div class="d-flex align-items-center justify-content-between">
              <div class="kpi-icon" style="width:42px;height:42px;border-radius:13px;">
                <i data-lucide="${C.escapeHtml(cat.icon || "tag")}" style="width:20px;height:20px;"></i>
              </div>
              <span class="ticket-code">${cat.complaint_count} tickets</span>
            </div>
            <div>
              <h3 style="font-family:var(--font-display);font-size:1.05rem;font-weight:700;margin:0 0 4px;">${C.escapeHtml(cat.name)}</h3>
              <p style="font-size:0.83rem;color:#64748B;margin:0;line-height:1.45;">${C.escapeHtml(cat.description || "No description provided.")}</p>
            </div>
            <div class="d-flex justify-content-end gap-2 mt-auto pt-2 border-top">
              <button type="button" class="btn-glass btn-xs" onclick="AdminPortal.openCategoryModal(${cat.id})">
                <i data-lucide="pencil" style="width:13px;height:13px;"></i> Edit
              </button>
              <button type="button" class="btn-danger-soft btn-xs" data-del-cat="${cat.id}">
                <i data-lucide="trash-2" style="width:13px;height:13px;"></i>
              </button>
            </div>
          </div>`
        )
        .join("");
      grid.querySelectorAll("[data-del-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = categoryCache[btn.getAttribute("data-del-cat")];
          if (item) deleteCategory(item.id, item.name);
        });
      });
      C.refreshIcons();
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  function openCategoryModal(catId = null) {
    const cat = catId ? categoryCache[catId] : null;
    document.getElementById("cat-modal-title").textContent = cat ? "Edit Category" : "New Category";
    document.getElementById("cat-id").value = cat ? cat.id : "";
    document.getElementById("cat-name").value = cat ? cat.name : "";
    document.getElementById("cat-description").value = cat ? cat.description : "";
    document.getElementById("cat-icon").value = cat ? cat.icon || "tag" : "tag";
    C.openModal("category-form-modal");
  }

  function deleteCategory(id, name) {
    C.confirm({
      title: "Delete Category",
      message: `Delete category "${name}"? Categories referenced by existing complaints cannot be deleted.`,
      confirmLabel: "Delete",
      danger: true,
      onConfirm: async () => {
        try {
          const res = await C.api(`/api/admin/categories/${id}`, { method: "DELETE" });
          C.toast(res.message, "success");
          loadCategoriesGrid();
        } catch (err) {
          C.toast(err.message, "error");
        }
      },
    });
  }

  async function initCategoriesPage() {
    await loadCategoriesGrid();
    const form = document.getElementById("category-form");
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const id = document.getElementById("cat-id").value;
        const payload = {
          name: document.getElementById("cat-name").value.trim(),
          description: document.getElementById("cat-description").value.trim(),
          icon: document.getElementById("cat-icon").value,
        };
        try {
          const res = id
            ? await C.api(`/api/admin/categories/${id}`, { method: "PUT", body: payload })
            : await C.api("/api/admin/categories", { method: "POST", body: payload });
          C.toast(res.message, "success");
          C.closeModal("category-form-modal");
          loadCategoriesGrid();
        } catch (err) {
          C.toast(err.message, "error");
        }
      });
    }
  }

  // ---------------- ANALYTICS ----------------
  async function initAnalyticsPage() {
    try {
      const [stats, analytics] = await Promise.all([
        C.api("/api/stats"),
        C.api("/api/admin/analytics"),
      ]);
      C.animateNumber(document.getElementById("ana-rate"), stats.resolution_rate, "%");
      C.animateNumber(document.getElementById("ana-avg-hrs"), stats.avg_resolution_hours, "h");
      C.animateNumber(document.getElementById("ana-staff"), stats.active_staff);
      C.animateNumber(document.getElementById("ana-cats"), stats.category_count);
      renderAdminCharts(analytics);
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  // ---------------- ACTIVITY AUDIT ----------------
  async function initActivityPage() {
    const reload = async (page = 1) => {
      const action = document.getElementById("activity-action-filter").value;
      try {
        const data = await C.api(`/api/admin/activity?page=${page}&per_page=20&action=${encodeURIComponent(action)}`);
        const wrap = document.getElementById("activity-audit-list");
        const logs = data.logs || [];
        wrap.innerHTML = logs.length
          ? `<div class="timeline">${logs
              .map(
                (l) => `
                <div class="timeline-item" ${l.complaint_id ? `style="cursor:pointer;" onclick="Campus.openComplaintDetail(${l.complaint_id})"` : ""}>
                  <div class="timeline-dot role-${C.escapeHtml(l.actor_role)}">
                    <i data-lucide="activity" style="width:14px;height:14px;"></i>
                  </div>
                  <div class="timeline-body">
                    <div class="timeline-head">
                      <strong>${C.escapeHtml(l.action)} ${l.ticket_code ? `<span class="ticket-code ms-1" style="font-size:0.68rem;">${C.escapeHtml(l.ticket_code)}</span>` : ""}</strong>
                      <span class="timeline-time">${C.formatDateTime(l.created_at)}</span>
                    </div>
                    <p class="timeline-detail"><strong>${C.escapeHtml(l.actor)}</strong> (${C.escapeHtml(l.actor_role)}) — ${C.escapeHtml(l.details)}</p>
                  </div>
                </div>`
              )
              .join("")}</div>`
          : `<div class="empty-state"><p>No matching audit events.</p></div>`;
        C.refreshIcons();

        const pg = data.pagination;
        pg.has_prev = pg.page > 1;
        pg.has_next = pg.page < pg.total_pages;
        renderPagination(pg, reload);
      } catch (err) {
        C.toast(err.message, "error");
      }
    };

    document.getElementById("activity-action-filter").addEventListener("change", () => reload(1));
    await reload(1);
  }

  window.AdminPortal = { openStaffModal, deleteStaff, openCategoryModal, deleteCategory };

  document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.page;
    if (document.body.dataset.role !== "admin") return;
    C.setComplaintChangeListener(() => {
      if (page === "dashboard") initDashboard();
    });
    if (page === "dashboard") initDashboard();
    if (page === "complaints") initComplaintsPage();
    if (page === "staff") initStaffPage();
    if (page === "categories") initCategoriesPage();
    if (page === "analytics") initAnalyticsPage();
    if (page === "activity") initActivityPage();
  });
})(window.Campus);
