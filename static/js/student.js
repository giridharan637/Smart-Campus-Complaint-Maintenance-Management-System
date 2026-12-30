/* ==========================================================
   Smart Campus Ops — Student Portal Module
   ========================================================== */

(function (C) {
  let categories = [];

  async function loadCategories() {
    if (categories.length) return categories;
    const data = await C.api("/api/categories");
    categories = data.categories || [];
    return categories;
  }

  async function populateCategorySelect(id, includeAll = false) {
    const sel = document.getElementById(id);
    if (!sel) return;
    const cats = await loadCategories();
    const first = includeAll
      ? `<option value="all">All Categories</option>`
      : `<option value="">Select category…</option>`;
    sel.innerHTML =
      first + cats.map((c) => `<option value="${c.id}">${C.escapeHtml(c.name)}</option>`).join("");
  }

  // ---------------- STUDENT DASHBOARD ----------------
  async function initDashboard() {
    try {
      const [stats, listData, notifData] = await Promise.all([
        C.api("/api/stats"),
        C.api("/api/complaints?per_page=5&sort=newest"),
        C.api("/api/notifications?limit=6"),
      ]);

      C.animateNumber(document.getElementById("kpi-total"), stats.total);
      C.animateNumber(document.getElementById("kpi-pending"), stats.pending);
      C.animateNumber(document.getElementById("kpi-progress"), stats.in_progress);
      C.animateNumber(document.getElementById("kpi-resolved"), stats.resolved);

      const rateBadge = document.getElementById("kpi-rate-text");
      if (rateBadge) rateBadge.textContent = `${stats.resolution_rate}% resolved`;

      const navBadge = document.getElementById("nav-open-badge");
      if (navBadge) {
        const openCount = stats.pending + stats.in_progress;
        navBadge.textContent = openCount;
        navBadge.style.display = openCount > 0 ? "inline-flex" : "none";
      }

      renderRecentTable(listData.complaints || []);
      renderActivityFeed("student-notif-feed", notifData.notifications || []);
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  function renderRecentTable(items) {
    const tbody = document.getElementById("student-recent-body");
    if (!tbody) return;
    if (!items.length) {
      tbody.innerHTML = `<tr><td colspan="5">
        <div class="empty-state">
          <div class="empty-icon"><i data-lucide="inbox"></i></div>
          <h4>No complaints submitted yet</h4>
          <p>Spot a broken light, AC fault, or plumbing leak? Report it in seconds.</p>
          <a href="/student/submit" class="btn-accent">Submit New Complaint</a>
        </div>
      </td></tr>`;
      C.refreshIcons();
      return;
    }

    tbody.innerHTML = items
      .map(
        (c) => `
        <tr style="cursor:pointer;" onclick="Campus.openComplaintDetail(${c.id})">
          <td><span class="ticket-code">${C.escapeHtml(c.ticket_code)}</span></td>
          <td>
            <span class="cell-title">${C.escapeHtml(c.title)}</span>
            <span class="cell-sub">${C.escapeHtml(c.category_name)} · ${C.escapeHtml(c.building)}, ${C.escapeHtml(c.room_number)}</span>
          </td>
          <td>${C.priorityBadge(c.priority)}</td>
          <td>${C.statusBadge(c.status)}</td>
          <td class="text-muted" style="font-size:0.8rem;">${C.timeAgo(c.updated_at)}</td>
        </tr>`
      )
      .join("");
  }

  function renderActivityFeed(elId, items) {
    const el = document.getElementById(elId);
    if (!el) return;
    if (!items.length) {
      el.innerHTML = `<div class="empty-state py-4"><p class="mb-0">You're all caught up. Updates will appear here.</p></div>`;
      return;
    }
    el.innerHTML = `<div class="timeline">${items
      .map(
        (n) => `
        <div class="timeline-item" style="cursor:pointer;" onclick="${n.complaint_id ? `Campus.openComplaintDetail(${n.complaint_id})` : ""}">
          <div class="timeline-dot role-${C.escapeHtml(n.actor_role)}">
            <i data-lucide="bell" style="width:14px;height:14px;"></i>
          </div>
          <div class="timeline-body">
            <div class="timeline-head">
              <strong>${C.escapeHtml(n.action)} ${n.ticket_code ? `<span class="ticket-code ms-1" style="font-size:0.68rem;">${C.escapeHtml(n.ticket_code)}</span>` : ""}</strong>
              <span class="timeline-time">${C.timeAgo(n.created_at)}</span>
            </div>
            <p class="timeline-detail">${C.escapeHtml(n.details)}</p>
          </div>
        </div>`
      )
      .join("")}</div>`;
    C.refreshIcons();
  }

  // ---------------- SUBMIT FORM ----------------
  async function initSubmitPage() {
    await populateCategorySelect("cmp-category", false);
    const form = document.getElementById("complaint-submit-form");
    const dropzone = document.getElementById("image-dropzone");
    const fileInput = document.getElementById("cmp-image");
    const preview = document.getElementById("image-preview");
    const previewWrap = document.getElementById("image-preview-wrap");
    const clearImgBtn = document.getElementById("clear-image-btn");

    function showPreview(file) {
      if (!file) {
        previewWrap.style.display = "none";
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        C.toast("Image must be smaller than 5 MB.", "error");
        fileInput.value = "";
        previewWrap.style.display = "none";
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        preview.src = e.target.result;
        previewWrap.style.display = "block";
      };
      reader.readAsDataURL(file);
    }

    if (dropzone && fileInput) {
      dropzone.addEventListener("click", (e) => {
        if (e.target.closest("#clear-image-btn")) return;
        fileInput.click();
      });
      fileInput.addEventListener("change", () => showPreview(fileInput.files[0]));
      ["dragenter", "dragover"].forEach((ev) =>
        dropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          dropzone.classList.add("dragover");
        })
      );
      ["dragleave", "drop"].forEach((ev) =>
        dropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          dropzone.classList.remove("dragover");
        })
      );
      dropzone.addEventListener("drop", (e) => {
        const file = e.dataTransfer.files[0];
        if (file) {
          const dt = new DataTransfer();
          dt.items.add(file);
          fileInput.files = dt.files;
          showPreview(file);
        }
      });
    }

    if (clearImgBtn) {
      clearImgBtn.addEventListener("click", () => {
        fileInput.value = "";
        previewWrap.style.display = "none";
      });
    }

    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = document.getElementById("submit-complaint-btn");
        btn.disabled = true;
        btn.innerHTML = `<span>Submitting…</span>`;

        const fd = new FormData(form);
        try {
          const res = await C.api("/api/complaints", {
            method: "POST",
            body: fd,
          });
          C.toast(res.message, "success");
          setTimeout(() => {
            window.location.href = "/student/complaints";
          }, 600);
        } catch (err) {

    const warning = document.getElementById("duplicate-warning");
    const message = document.getElementById("duplicate-message");

    if (err.status === 409 && warning) {

        warning.style.display = "block";

        message.textContent =
            err.payload.message +
            " Existing Ticket: " +
            err.payload.ticket_code;

        warning.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        C.refreshIcons();

    } else {
        C.toast(err.message, "error");
    }

    btn.disabled = false;

    btn.innerHTML = `
        <i data-lucide="send" style="width:16px;height:16px;"></i>
        Submit Complaint
    `;

    C.refreshIcons();
}
      });
    }
  }

  // ---------------- MY COMPLAINTS LIST ----------------
  let currentPage = 1;

  async function initComplaintsPage() {
    await populateCategorySelect("filter-category", true);

    const urlParams = new URLSearchParams(window.location.search);
    const initialSearch = urlParams.get("search");
    if (initialSearch) document.getElementById("filter-search").value = initialSearch;

    const reload = async (page = 1) => {
      currentPage = page;
      const params = new URLSearchParams({
        page: String(currentPage),
        per_page: "8",
        search: document.getElementById("filter-search").value.trim(),
        status: document.getElementById("filter-status").value,
        priority: document.getElementById("filter-priority").value,
        category_id: document.getElementById("filter-category").value,
        sort: document.getElementById("filter-sort").value,
      });

      const tbody = document.getElementById("student-complaints-body");
      tbody.innerHTML = `<tr><td colspan="7"><div class="skeleton my-2"></div><div class="skeleton my-2"></div></td></tr>`;

      try {
        const data = await C.api(`/api/complaints?${params.toString()}`);
        const items = data.complaints || [];
        const pg = data.pagination;

        document.getElementById("complaints-total-label").textContent = `${pg.total} complaint${pg.total === 1 ? "" : "s"}`;

        if (!items.length) {
          tbody.innerHTML = `<tr><td colspan="7">
            <div class="empty-state">
              <div class="empty-icon"><i data-lucide="search-x"></i></div>
              <h4>No matching complaints</h4>
              <p>Try clearing your filters or submit a new campus issue.</p>
              <a href="/student/submit" class="btn-accent btn-xs">Submit Complaint</a>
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
                <span class="cell-sub">${C.escapeHtml(c.category_name)}</span>
              </td>
              <td>
                <span style="font-weight:500;">${C.escapeHtml(c.building)}</span>
                <span class="cell-sub">${C.escapeHtml(c.room_number)}</span>
              </td>
              <td>${C.priorityBadge(c.priority)}</td>
              <td>${C.statusBadge(c.status)}</td>
              <td class="text-muted" style="font-size:0.8rem;">${c.assigned_staff_name ? C.escapeHtml(c.assigned_staff_name) : "—"}</td>
              <td>
                <div class="d-flex gap-1">
                  <button type="button" class="btn-glass btn-xs" onclick="Campus.openComplaintDetail(${c.id})">
                    <i data-lucide="eye" style="width:14px;height:14px;"></i> View
                  </button>
                  ${
                    c.status === "Submitted"
                      ? `<button type="button" class="btn-glass btn-xs" onclick="StudentPortal.openEditModal(${c.id})" title="Edit">
                          <i data-lucide="pencil" style="width:13px;height:13px;"></i>
                        </button>`
                      : ""
                  }
                </div>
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

    ["filter-status", "filter-priority", "filter-category", "filter-sort"].forEach((id) => {
      document.getElementById(id).addEventListener("change", () => reload(1));
    });
    let searchTimer;
    document.getElementById("filter-search").addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => reload(1), 260);
    });
    document.getElementById("filter-reset-btn").addEventListener("click", () => {
      document.getElementById("filter-search").value = "";
      document.getElementById("filter-status").value = "all";
      document.getElementById("filter-priority").value = "all";
      document.getElementById("filter-category").value = "all";
      document.getElementById("filter-sort").value = "newest";
      reload(1);
    });

    const editForm = document.getElementById("student-edit-form");
    if (editForm) {
      editForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const id = document.getElementById("edit-cmp-id").value;
        const payload = {
          title: document.getElementById("edit-cmp-title").value.trim(),
          category_id: Number(document.getElementById("edit-cmp-category").value),
          building: document.getElementById("edit-cmp-building").value,
          room_number: document.getElementById("edit-cmp-room").value.trim(),
          priority: document.getElementById("edit-cmp-priority").value,
          description: document.getElementById("edit-cmp-description").value.trim(),
        };
        try {
          const res = await C.api(`/api/complaints/${id}`, { method: "PUT", body: payload });
          C.toast(res.message, "success");
          C.closeModal("student-edit-modal");
          reload(currentPage);
        } catch (err) {
          C.toast(err.message, "error");
        }
      });
    }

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

  async function openEditModal(id) {
    await populateCategorySelect("edit-cmp-category", false);
    try {
      const data = await C.api(`/api/complaints/${id}`);
      const c = data.complaint;
      document.getElementById("edit-cmp-id").value = c.id;
      document.getElementById("edit-cmp-title").value = c.title;
      document.getElementById("edit-cmp-category").value = c.category_id;
      document.getElementById("edit-cmp-building").value = c.building;
      document.getElementById("edit-cmp-room").value = c.room_number;
      document.getElementById("edit-cmp-priority").value = c.priority;
      document.getElementById("edit-cmp-description").value = c.description;
      C.openModal("student-edit-modal");
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  // ---------------- NOTIFICATIONS & PROFILE ----------------
  async function initNotificationsPage() {
    try {
      const data = await C.api("/api/notifications?limit=40");
      renderActivityFeed("notifications-full-list", data.notifications || []);
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  async function initProfilePage() {
    try {
      const stats = await C.api("/api/stats");
      C.animateNumber(document.getElementById("prof-total"), stats.total);
      C.animateNumber(document.getElementById("prof-pending"), stats.pending);
      C.animateNumber(document.getElementById("prof-resolved"), stats.resolved);
    } catch (err) {
      C.toast(err.message, "error");
    }
  }

  window.StudentPortal = { openEditModal };

  document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.page;
    if (document.body.dataset.role !== "student") return;
    C.setComplaintChangeListener(() => {
      if (page === "dashboard") initDashboard();
    });
    if (page === "dashboard") initDashboard();
    if (page === "submit") initSubmitPage();
    if (page === "complaints") initComplaintsPage();
    if (page === "notifications") initNotificationsPage();
    if (page === "profile") initProfilePage();
  });
})(window.Campus);
