/* ==========================================================
   Smart Campus Ops — Reusable Complaint Detail & Action Modal
   ========================================================== */

(function (C) {
  let cachedStaff = null;
  let onMutationCallback = null;

  C.setComplaintChangeListener = function (fn) {
    onMutationCallback = fn;
  };

  async function notifyChange() {
    if (typeof onMutationCallback === "function") {
      await onMutationCallback();
    }
  }

  async function getStaffList() {
    if (cachedStaff) return cachedStaff;
    const data = await C.api("/api/admin/staff");
    cachedStaff = (data.staff || []).filter((s) => s.is_active);
    return cachedStaff;
  }

  function renderStepper(status) {
    if (status === "Rejected") {
      return `<div class="note-callout" style="background:rgba(244,63,94,0.09);border:1px solid rgba(244,63,94,0.25);color:#BE123C;">
        <strong>Ticket Rejected</strong> — This request was reviewed and closed without maintenance dispatch.
      </div>`;
    }
    const steps = ["Submitted", "Assigned", "In Progress", "Resolved"];
    const idx = steps.indexOf(status);
    return `<div class="status-stepper">
      ${steps
        .map((step, i) => {
          const cls = i < idx ? "done" : i === idx ? "current" : "";
          const icon = i < idx ? "check-circle-2" : i === idx ? "loader" : "circle";
          return `<div class="step-node ${cls}">
            <i data-lucide="${icon}" style="width:16px;height:16px;"></i>
            <span>${step}</span>
          </div>`;
        })
        .join("")}
    </div>`;
  }

  function renderTimeline(logs) {
    if (!logs || !logs.length) {
      return `<p class="text-muted" style="font-size:0.84rem;">No activity recorded yet.</p>`;
    }
    return `<div class="timeline">
      ${logs
        .map(
          (l) => `
          <div class="timeline-item">
            <div class="timeline-dot role-${C.escapeHtml(l.actor_role)}">
              <i data-lucide="activity" style="width:14px;height:14px;"></i>
            </div>
            <div class="timeline-body">
              <div class="timeline-head">
                <strong>${C.escapeHtml(l.action)} <span style="font-weight:400;color:#64748B;">by ${C.escapeHtml(l.actor)}</span></strong>
                <span class="timeline-time">${C.formatDateTime(l.created_at)}</span>
              </div>
              <p class="timeline-detail">${C.escapeHtml(l.details)}</p>
            </div>
          </div>`
        )
        .join("")}
    </div>`;
  }

  function renderRoleActions(c, role, staffList) {
    if (role === "student") {
      if (c.status === "Submitted") {
        return `
          <div class="d-flex gap-2 flex-wrap mt-3">
            <button type="button" class="btn-danger-soft" id="detail-delete-btn">
              <i data-lucide="trash-2" style="width:15px;height:15px;"></i> Withdraw Complaint
            </button>
          </div>`;
      }
      return "";
    }

    if (role === "admin") {
      const staffOpts = staffList
        .map(
          (s) =>
            `<option value="${s.id}" ${c.assigned_staff_id === s.id ? "selected" : ""}>${C.escapeHtml(s.name)} — ${C.escapeHtml(s.specialty)}</option>`
        )
        .join("");

      const statusOpts = ["Submitted", "Assigned", "In Progress", "Resolved", "Rejected"]
        .map((st) => `<option value="${st}" ${c.status === st ? "selected" : ""}>${st}</option>`)
        .join("");

      const prioOpts = ["Low", "Medium", "High", "Critical"]
        .map((p) => `<option value="${p}" ${c.priority === p ? "selected" : ""}>${p}</option>`)
        .join("");

      return `
        <div class="glass-panel mt-3" style="padding:16px;background:rgba(146,112,255,0.04);border-color:rgba(146,112,255,0.2);">
          <div class="panel-title mb-3" style="font-size:0.93rem;">
            <i data-lucide="sliders-horizontal" style="width:16px;height:16px;color:var(--accent);"></i> Admin Controls
          </div>
          <div class="row g-2 mb-2">
            <div class="col-md-7">
              <label class="form-label-modern">Assign / Reassign Technician</label>
              <select class="form-select-modern" id="detail-assign-select">
                <option value="">Select staff member…</option>
                ${staffOpts}
              </select>
            </div>
            <div class="col-md-5 d-flex align-items-end">
              <button type="button" class="btn-accent w-100" id="detail-assign-btn">
                <i data-lucide="user-check" style="width:15px;height:15px;"></i> Assign Staff
              </button>
            </div>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-md-4">
              <label class="form-label-modern">Status</label>
              <select class="form-select-modern" id="detail-status-select">${statusOpts}</select>
            </div>
            <div class="col-md-4">
              <label class="form-label-modern">Priority</label>
              <select class="form-select-modern" id="detail-priority-select">${prioOpts}</select>
            </div>
            <div class="col-md-4 d-flex align-items-end">
              <button type="button" class="btn-glass w-100" id="detail-update-meta-btn">
                <i data-lucide="save" style="width:15px;height:15px;"></i> Save Changes
              </button>
            </div>
          </div>
          <div class="mt-2">
            <label class="form-label-modern">Add Internal Note (Admin only)</label>
            <div class="d-flex gap-2">
              <input type="text" class="form-control-modern" id="detail-internal-note" placeholder="e.g. Spare part ordered, notify HOD if delayed…" value="">
              <button type="button" class="btn-glass" id="detail-note-btn">Save Note</button>
            </div>
          </div>
          <div class="d-flex justify-content-end mt-3 pt-2 border-top">
            <button type="button" class="btn-danger-soft btn-xs" id="detail-delete-btn">
              <i data-lucide="trash-2" style="width:14px;height:14px;"></i> Delete Ticket
            </button>
          </div>
        </div>`;
    }

    if (role === "staff") {
      if (c.status === "Resolved") {
        return `<div class="note-callout resolution mt-3"><strong>Completed</strong> — This task has been marked resolved.</div>`;
      }
      return `
        <div class="glass-panel mt-3" style="padding:16px;background:rgba(20,184,166,0.05);border-color:rgba(20,184,166,0.25);">
          <div class="panel-title mb-3" style="font-size:0.93rem;">
            <i data-lucide="wrench" style="width:16px;height:16px;color:var(--accent);"></i> Technician Actions
          </div>
          <div class="d-flex flex-wrap gap-2 mb-3">
            ${
              !c.accepted_at
                ? `<button type="button" class="btn-accent" id="detail-accept-btn">
                    <i data-lucide="check" style="width:15px;height:15px;"></i> Accept Task
                  </button>`
                : `<span class="status-pill status-resolved"><i data-lucide="check-circle-2" style="width:13px;height:13px;"></i> Accepted ${C.timeAgo(c.accepted_at)}</span>`
            }
            ${
              c.status === "Assigned"
                ? `<button type="button" class="btn-glass" id="detail-start-btn">
                    <i data-lucide="play" style="width:15px;height:15px;"></i> Mark In Progress
                  </button>`
                : ""
            }
          </div>
          <div class="mb-3">
            <label class="form-label-modern">Add Work Note</label>
            <div class="d-flex gap-2">
              <input type="text" class="form-control-modern" id="detail-work-note" placeholder="Inspection finding, parts needed, progress update…">
              <button type="button" class="btn-glass" id="detail-work-note-btn">Add Note</button>
            </div>
          </div>
          <div>
            <label class="form-label-modern">Resolution Description (required to mark Resolved)</label>
            <textarea class="form-control-modern mb-2" rows="2" id="detail-resolution-text" placeholder="Describe the fix performed and verification steps…"></textarea>
            <button type="button" class="btn-success-soft" id="detail-resolve-btn">
              <i data-lucide="check-check" style="width:15px;height:15px;"></i> Mark Resolved
            </button>
          </div>
        </div>`;
    }

    return "";
  }

  function wireActions(c, role) {
    const delBtn = document.getElementById("detail-delete-btn");
    if (delBtn) {
      delBtn.addEventListener("click", () => {
        C.confirm({
          title: role === "student" ? "Withdraw Complaint" : "Delete Complaint",
          message: `Are you sure you want to permanently remove ${c.ticket_code}? This cannot be undone.`,
          confirmLabel: "Delete",
          danger: true,
          onConfirm: async () => {
            try {
              const res = await C.api(`/api/complaints/${c.id}`, { method: "DELETE" });
              C.toast(res.message, "success");
              C.closeModal("complaint-detail-modal");
              await notifyChange();
            } catch (err) {
              C.toast(err.message, "error");
            }
          },
        });
      });
    }

    const assignBtn = document.getElementById("detail-assign-btn");
    if (assignBtn) {
      assignBtn.addEventListener("click", async () => {
        const staffId = document.getElementById("detail-assign-select").value;
        if (!staffId) return C.toast("Please choose a maintenance technician.", "error");
        assignBtn.disabled = true;
        try {
          const res = await C.api(`/api/complaints/${c.id}/assign`, {
            method: "POST",
            body: { staff_id: Number(staffId) },
          });
          C.toast(res.message, "success");
          await notifyChange();
          await C.openComplaintDetail(c.id);
        } catch (err) {
          C.toast(err.message, "error");
          assignBtn.disabled = false;
        }
      });
    }

    const metaBtn = document.getElementById("detail-update-meta-btn");
    if (metaBtn) {
      metaBtn.addEventListener("click", async () => {
        const status = document.getElementById("detail-status-select").value;
        const priority = document.getElementById("detail-priority-select").value;
        metaBtn.disabled = true;
        try {
          const res = await C.api(`/api/complaints/${c.id}`, {
            method: "PUT",
            body: { status, priority },
          });
          C.toast(res.message, "success");
          await notifyChange();
          await C.openComplaintDetail(c.id);
        } catch (err) {
          C.toast(err.message, "error");
          metaBtn.disabled = false;
        }
      });
    }

    const internalNoteBtn = document.getElementById("detail-note-btn");
    if (internalNoteBtn) {
      internalNoteBtn.addEventListener("click", async () => {
        const note = document.getElementById("detail-internal-note").value.trim();
        if (note.length < 3) return C.toast("Enter at least 3 characters for the note.", "error");
        try {
          const res = await C.api(`/api/complaints/${c.id}/notes`, {
            method: "POST",
            body: { note, type: "internal" },
          });
          C.toast(res.message, "success");
          await notifyChange();
          await C.openComplaintDetail(c.id);
        } catch (err) {
          C.toast(err.message, "error");
        }
      });
    }

    const acceptBtn = document.getElementById("detail-accept-btn");
    if (acceptBtn) {
      acceptBtn.addEventListener("click", async () => {
        acceptBtn.disabled = true;
        try {
          const res = await C.api(`/api/complaints/${c.id}/accept`, { method: "POST" });
          C.toast(res.message, "success");
          await notifyChange();
          await C.openComplaintDetail(c.id);
        } catch (err) {
          C.toast(err.message, "error");
          acceptBtn.disabled = false;
        }
      });
    }

    const startBtn = document.getElementById("detail-start-btn");
    if (startBtn) {
      startBtn.addEventListener("click", async () => {
        startBtn.disabled = true;
        try {
          const res = await C.api(`/api/complaints/${c.id}/status`, {
            method: "POST",
            body: { status: "In Progress", note: "Technician started work on-site." },
          });
          C.toast(res.message, "success");
          await notifyChange();
          await C.openComplaintDetail(c.id);
        } catch (err) {
          C.toast(err.message, "error");
          startBtn.disabled = false;
        }
      });
    }

    const workNoteBtn = document.getElementById("detail-work-note-btn");
    if (workNoteBtn) {
      workNoteBtn.addEventListener("click", async () => {
        const note = document.getElementById("detail-work-note").value.trim();
        if (note.length < 3) return C.toast("Enter at least 3 characters for your work note.", "error");
        try {
          const res = await C.api(`/api/complaints/${c.id}/notes`, {
            method: "POST",
            body: { note, type: "work" },
          });
          C.toast(res.message, "success");
          await notifyChange();
          await C.openComplaintDetail(c.id);
        } catch (err) {
          C.toast(err.message, "error");
        }
      });
    }

    const resolveBtn = document.getElementById("detail-resolve-btn");
    if (resolveBtn) {
      resolveBtn.addEventListener("click", async () => {
        const note = document.getElementById("detail-resolution-text").value.trim();
        if (note.length < 5) {
          return C.toast("Please describe how the issue was resolved (min 5 chars).", "error");
        }
        resolveBtn.disabled = true;
        try {
          const res = await C.api(`/api/complaints/${c.id}/status`, {
            method: "POST",
            body: { status: "Resolved", resolution_note: note },
          });
          C.toast(res.message, "success");
          await notifyChange();
          await C.openComplaintDetail(c.id);
        } catch (err) {
          C.toast(err.message, "error");
          resolveBtn.disabled = false;
        }
      });
    }
  }

  C.openComplaintDetail = async function (complaintId) {
    const body = document.getElementById("complaint-detail-body");
    const titleEl = document.getElementById("complaint-detail-title");
    if (!body || !titleEl) return;

    titleEl.textContent = "Loading complaint…";
    body.innerHTML = `<div class="d-flex flex-column gap-2 py-3"><div class="skeleton" style="width:70%;"></div><div class="skeleton" style="width:100%;height:70px;"></div><div class="skeleton" style="width:85%;"></div></div>`;
    C.openModal("complaint-detail-modal");

    const role = document.body.dataset.role;
    try {
      const [detailData, staffList] = await Promise.all([
        C.api(`/api/complaints/${complaintId}`),
        role === "admin" ? getStaffList() : Promise.resolve([]),
      ]);
      const c = detailData.complaint;
      titleEl.innerHTML = `<span class="ticket-code me-2">${C.escapeHtml(c.ticket_code)}</span> ${C.escapeHtml(c.title)}`;

      body.innerHTML = `
        <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
          <div class="d-flex align-items-center gap-2 flex-wrap">
            ${C.statusBadge(c.status)}
            ${C.priorityBadge(c.priority)}
            <span class="badge rounded-pill text-bg-light border">${C.escapeHtml(c.category_name)}</span>
          </div>
          <span class="text-muted" style="font-size:0.78rem;">Created ${C.formatDateTime(c.created_at)}</span>
        </div>

        ${renderStepper(c.status)}

        <div class="meta-grid">
          <div class="meta-tile"><small>Building</small><span>${C.escapeHtml(c.building)}</span></div>
          <div class="meta-tile"><small>Room / Area</small><span>${C.escapeHtml(c.room_number)}</span></div>
          <div class="meta-tile"><small>Reported By</small><span>${C.escapeHtml(c.student_name)}</span></div>
          <div class="meta-tile"><small>Assigned To</small><span>${c.assigned_staff_name ? C.escapeHtml(c.assigned_staff_name) : "Unassigned"}</span></div>
          <div class="meta-tile"><small>Last Updated</small><span>${C.formatDateTime(c.updated_at)}</span></div>
          <div class="meta-tile"><small>Resolved On</small><span>${c.resolved_at ? C.formatDateTime(c.resolved_at) : "—"}</span></div>
        </div>

        <div class="mb-3">
          <div class="form-label-modern">Issue Description</div>
          <p style="font-size:0.9rem;color:#334155;line-height:1.6;margin:0;white-space:pre-line;">${C.escapeHtml(c.description)}</p>
        </div>

        ${
          c.image_url
            ? `<div class="complaint-photo-box">
                <a href="${C.escapeHtml(c.image_url)}" target="_blank" rel="noopener">
                  <img src="${C.escapeHtml(c.image_url)}" alt="Complaint attachment">
                </a>
              </div>`
            : ""
        }

        ${
          c.resolution_note
            ? `<div class="note-callout resolution"><strong><i data-lucide="check-circle-2" style="width:14px;height:14px;"></i> Resolution Notes:</strong> ${C.escapeHtml(c.resolution_note)}</div>`
            : ""
        }

        ${
          role === "admin" && c.internal_note
            ? `<div class="note-callout internal"><strong><i data-lucide="lock" style="width:14px;height:14px;"></i> Internal Admin Note:</strong> ${C.escapeHtml(c.internal_note)}</div>`
            : ""
        }

        ${renderRoleActions(c, role, staffList)}

        <div class="mt-4 pt-3 border-top">
          <div class="panel-title mb-3" style="font-size:0.95rem;">
            <i data-lucide="history" style="width:16px;height:16px;color:var(--accent);"></i> Tracking Timeline
          </div>
          ${renderTimeline(c.activity_logs)}
        </div>
      `;

      C.refreshIcons();
      wireActions(c, role);
    } catch (err) {
      titleEl.textContent = "Unable to load ticket";
      body.innerHTML = `<div class="empty-state"><p>${C.escapeHtml(err.message)}</p></div>`;
    }
  };
})(window.Campus);
