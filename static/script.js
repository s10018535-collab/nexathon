// static/script.js
// Full frontend logic for Hostel Management Portal
// Talks to Flask backend at same origin (change API if served separately)

const API = ""; // e.g. "http://localhost:5000" if frontend served elsewhere

let currentUser = null;
let studentName = "student1";
let currentOutpassId = null;

// ================= ROLE SWITCHING =================
document.querySelectorAll(".role-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".role-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".role-panel").forEach(p => p.classList.remove("active-role"));
    document.getElementById(btn.dataset.role + "Panel").classList.add("active-role");
  });
});

// ================= HELPERS =================
async function api(path, opts = {}) {
  const r = await fetch(API + path, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}

function esc(s) {
  return String(s).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
}

function notifyUI(msg, type = "info") {
  const colors = { info: "#1e4a8b", success: "#1d7a4c", error: "#b13e3e" };
  const box = document.createElement("div");
  box.style.cssText = `position:fixed;top:16px;right:16px;background:${colors[type]};color:white;padding:12px 20px;border-radius:12px;z-index:9999;box-shadow:0 6px 20px rgba(0,0,0,0.2);font-size:0.9rem;max-width:320px;`;
  box.textContent = msg;
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3500);
}

// ================= LOGIN =================
document.getElementById("loginBtn").addEventListener("click", async () => {
  const username = document.getElementById("loginUser").value.trim();
  const password = document.getElementById("loginPass").value;
  const msg = document.getElementById("loginMsg");
  msg.textContent = "";
  msg.style.color = "#b13e3e";

  if (!username || !password) { msg.textContent = "Enter username and password"; return; }

  try {
    const data = await api("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    currentUser = data;
    if (data.role === "student") studentName = data.name;
    msg.style.color = "#1d7a4c";
    msg.textContent = `Welcome ${data.name} (${data.role})`;
    document.querySelector(`.role-btn[data-role="${data.role}"]`).click();

    if (data.role === "student") await loadStudentDashboard();
    if (data.role === "warden")  await loadWardenDashboard();
    if (data.role === "parent")  await loadParentDashboard();
  } catch (e) {
    msg.textContent = e.message || "Login failed";
  }
});

// ================= STUDENT DASHBOARD =================
async function loadStudentDashboard() {
  try {
    // Meta: menu, hot water, events, contacts
    const meta = await api("/api/meta");

    // Mess status (live)
    const status = await api("/api/mess/status");
    const badge = document.getElementById("messStatusBadge");
    if (status.open) {
      badge.className = "status-badge";
      badge.innerHTML = `<i class="fas fa-circle"></i> Mess open: ${status.sessions_open.join(", ")}`;
    } else {
      badge.className = "status-badge closed";
      badge.innerHTML = `<i class="fas fa-circle"></i> Mess closed`;
    }

    // Timings
    const timingsEl = document.getElementById("messTimings");
    timingsEl.innerHTML = "";
    Object.entries(status.menu).forEach(([meal, info]) => {
      const div = document.createElement("div");
      div.className = "mess-item";
      div.innerHTML = `<i class="fas fa-clock"></i> <span>${meal.charAt(0).toUpperCase() + meal.slice(1)}: ${info.start}–${info.end}</span>`;
      timingsEl.appendChild(div);
    });
    status.hot_water.forEach(hw => {
      const div = document.createElement("div");
      div.className = "mess-item";
      div.innerHTML = `<i class="fas fa-hot-tub"></i> <span>Hot water: ${hw}</span>`;
      timingsEl.appendChild(div);
    });

    // Menu
    const menuEl = document.getElementById("menuDay");
    menuEl.innerHTML = "";
    Object.entries(meta.menu).forEach(([meal, info]) => {
      const div = document.createElement("div");
      div.className = "menu-item";
      div.innerHTML = `<strong>${meal}</strong> <span>${esc(info.items)}</span>`;
      menuEl.appendChild(div);
    });

    // Contacts
    const contactsEl = document.getElementById("contactsList");
    contactsEl.innerHTML = "";
    Object.entries(meta.contacts).forEach(([key, c]) => {
      const div = document.createElement("div");
      div.className = "contact-item";
      div.innerHTML = `<i class="fas fa-phone"></i> <strong>${esc(key)}</strong>: ${esc(c.name)} – ${esc(c.phone)}`;
      contactsEl.appendChild(div);
    });

    // Events
    document.getElementById("eventsList").textContent =
      meta.events.map(e => `${e.name} (${e.date})`).join(", ");

    // Notifications
    renderNotifications(meta.notifications, "notificationList");

    // Chat greeting
    addChatMsg("Hi! I can help with complaints, mess menu, outpass, laundry, health, and contacts. Type a query.", "bot");
  } catch (e) {
    notifyUI("Failed to load dashboard: " + e.message, "error");
  }
}

function renderNotifications(list, containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = "";
  if (!list || !list.length) {
    el.innerHTML = `<div class="notif-item">No new notifications.</div>`;
    return;
  }
  list.slice().reverse().forEach(n => {
    const div = document.createElement("div");
    div.className = "notif-item";
    div.innerHTML = `<i class="fas fa-bell" style="color:#1e4a8b;margin-right:8px;"></i> ${esc(n.message)}`;
    el.appendChild(div);
  });
}

// ================= CHATBOT =================
const chatMessagesEl = document.getElementById("chatMessages");
const chatInputEl = document.getElementById("chatInput");
const sendChatBtn = document.getElementById("sendChatBtn");

function addChatMsg(text, sender = "user") {
  const div = document.createElement("div");
  div.className = `msg ${sender}`;
  div.textContent = text;
  chatMessagesEl.appendChild(div);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

async function sendChat() {
  const text = chatInputEl.value.trim();
  if (!text) return;
  addChatMsg(text, "user");
  chatInputEl.value = "";
  try {
    const res = await api("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, student: studentName })
    });
    addChatMsg(res.reply || "…", "bot");
    // If the chatbot created a complaint, update the UI
    if (res.action === "complaint_created" && res.data) {
      const c = res.data;
      document.getElementById("complaintStatusText").innerHTML =
        `Complaint #${c.id} (${esc(c.category)}): ${esc(c.text)} – <strong>${esc(c.status)}</strong>`;
      refreshNotifications();
    }
  } catch (e) {
    addChatMsg("⚠️ " + e.message, "bot");
  }
}

sendChatBtn.addEventListener("click", sendChat);
chatInputEl.addEventListener("keypress", e => { if (e.key === "Enter") sendChat(); });

// ================= FOOD FEEDBACK =================
document.getElementById("foodFeedbackBtn").addEventListener("click", async () => {
  const feedback = prompt("How was the food today?");
  if (!feedback) return;
  try {
    await api("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student: studentName, text: "FOOD FEEDBACK: " + feedback })
    });
    notifyUI("Food feedback recorded. Thank you!", "success");
    refreshNotifications();
  } catch (e) { notifyUI(e.message, "error"); }
});

// ================= COMPLAINT =================
document.getElementById("registerComplaint").addEventListener("click", async () => {
  const text = document.getElementById("complaintText").value.trim();
  if (!text) { notifyUI("Describe your complaint first", "error"); return; }
  try {
    const res = await api("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student: studentName, text })
    });
    const c = res.complaint;
    document.getElementById("complaintStatusText").innerHTML =
      `Complaint #${c.id} (${esc(c.category)}): ${esc(c.text)} – <strong>${esc(c.status)}</strong>`;
    document.getElementById("complaintText").value = "";
    notifyUI(`Complaint #${c.id} registered (${c.category})`, "success");
    refreshNotifications();
  } catch (e) { notifyUI(e.message, "error"); }
});

// ================= LAUNDRY =================
document.getElementById("laundryStatusBtn").addEventListener("click", async () => {
  try {
    const list = await api("/api/laundry?student=" + encodeURIComponent(studentName));
    if (!list.length) { notifyUI("No laundry records found for you.", "info"); return; }
    const lines = list.map(l => `#${l.id} ${l.items} — given ${l.given} — ${l.status}`).join("\n");
    alert("🧺 Your laundry:\n\n" + lines);
  } catch (e) { notifyUI(e.message, "error"); }
});

// ================= OUTPASS =================
document.getElementById("requestOutpass").addEventListener("click", async () => {
  const destination = document.getElementById("opDest").value.trim();
  const from_date = document.getElementById("opFrom").value;
  const to_date = document.getElementById("opTo").value;
  if (!destination || !from_date || !to_date) {
    notifyUI("Fill destination and both dates", "error");
    return;
  }
  try {
    const res = await api("/api/outpass", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student: studentName, destination, from_date, to_date })
    });
    currentOutpassId = res.outpass.id;
    document.getElementById("outpassStatus").innerHTML =
      `<i class="fas fa-clock"></i> Outpass #${res.outpass.id} sent. Awaiting parent approval.`;
    notifyUI("Outpass request sent to parent", "success");
    refreshNotifications();
  } catch (e) { notifyUI(e.message, "error"); }
});

document.getElementById("returnNotifyBtn").addEventListener("click", async () => {
  if (!currentOutpassId) {
    // fallback: find latest approved outpass
    try {
      const list = await api("/api/outpass");
      const mine = list.filter(o => o.student === studentName && o.warden_approved && !o.returned);
      if (!mine.length) { notifyUI("No active approved outpass to return from.", "error"); return; }
      currentOutpassId = mine[mine.length - 1].id;
    } catch (e) { notifyUI(e.message, "error"); return; }
  }
  try {
    await api(`/api/outpass/${currentOutpassId}/return`, { method: "POST" });
    document.getElementById("outpassStatus").innerHTML =
      `<i class="fas fa-check-circle" style="color:#1d7a4c;"></i> Returned — warden notified.`;
    notifyUI("Return notification sent to warden", "success");
    refreshNotifications();
  } catch (e) { notifyUI(e.message, "error"); }
});

// ================= HEALTH =================
document.getElementById("reportHealth").addEventListener("click", async () => {
  const issue = document.getElementById("healthIssue").value.trim();
  if (!issue) { notifyUI("Describe your health issue first", "error"); return; }
  try {
    const res = await api("/api/health", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student: studentName, issue })
    });
    document.getElementById("healthIssue").value = "";
    notifyUI(`Health report #${res.health.id} sent to warden`, "success");
    refreshNotifications();
  } catch (e) { notifyUI(e.message, "error"); }
});

// ================= REFRESH NOTIFICATIONS =================
async function refreshNotifications() {
  if (!currentUser) return;
  try {
    const list = await api("/api/notifications?role=" + currentUser.role);
    const container = currentUser.role === "student" ? "notificationList"
                   : currentUser.role === "warden"  ? "wardenComplaints"
                   : "parentOutpassList";
    // For warden/parent panels, notifications are rendered inside their own loaders,
    // so only re-render for student here.
    if (currentUser.role === "student") renderNotifications(list, "notificationList");
  } catch (e) { /* silent */ }
}

// ================= WARDEN DASHBOARD =================
async function loadWardenDashboard() {
  try {
    // Outpasses needing warden action
    const outpasses = await api("/api/outpass");
    const pending = outpasses.filter(o => o.parent_approved && !o.warden_approved);
    const opList = document.getElementById("wardenOutpassList");
    opList.innerHTML = pending.length ? "" : "<div>No pending outpasses.</div>";
    pending.forEach(o => {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;justify-content:space-between;gap:8px;margin-bottom:8px;align-items:center;";
      row.innerHTML = `<span>${esc(o.student)} → ${esc(o.destination)} (${esc(o.from_date)}–${esc(o.to_date)})</span>
                       <button class="button small" onclick="wardenApprove(${o.id})">Approve</button>`;
      opList.appendChild(row);
    });

    // All complaints
    const complaints = await api("/api/complaints");
    const cEl = document.getElementById("wardenComplaints");
    cEl.innerHTML = complaints.length ? "" : "<div>No complaints.</div>";
    complaints.slice().reverse().forEach(c => {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;align-items:center;font-size:0.85rem;";
      const statusColor = c.status === "resolved" ? "#1d7a4c" : c.status === "in_progress" ? "#c77b00" : "#b13e3e";
      row.innerHTML = `<span>#${c.id} [${esc(c.category)}] ${esc(c.text)} — <strong style="color:${statusColor}">${esc(c.status)}</strong>${c.escalated ? " ⚠️ escalated" : ""}</span>
        <span>
          ${c.status !== "resolved" ? `<button class="button small" onclick="resolveComplaint(${c.id})">Resolve</button>` : ""}
          ${!c.escalated ? `<button class="button small outline" onclick="escalateComplaint(${c.id})">Escalate</button>` : ""}
        </span>`;
      cEl.appendChild(row);
    });

    // Health reports
    const health = await api("/api/health");
    const hEl = document.getElementById("wardenHealth");
    hEl.innerHTML = health.length ? "" : "<div>No health reports.</div>";
    health.slice().reverse().forEach(h => {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;align-items:center;font-size:0.85rem;";
      row.innerHTML = `<span>#${h.id} ${esc(h.student)}: ${esc(h.issue)} — <strong>${esc(h.status)}</strong></span>
        ${h.status === "reported" ? `<button class="button small" onclick="sendHospital(${h.id})">Send to hospital</button>` : ""}`;
      hEl.appendChild(row);
    });

    // Warden notifications
    const notifs = await api("/api/notifications?role=warden");
    if (notifs.length) {
      notifyUI(`You have ${notifs.length} warden notifications`, "info");
    }
  } catch (e) {
    notifyUI("Warden dashboard error: " + e.message, "error");
  }
}

// Global action handlers (called from inline onclick)
window.wardenApprove = async function (id) {
  try {
    await api(`/api/outpass/${id}/warden_approve`, { method: "POST" });
    notifyUI(`Outpass #${id} approved`, "success");
    loadWardenDashboard();
  } catch (e) { notifyUI(e.message, "error"); }
};

window.resolveComplaint = async function (id) {
  try {
    await api(`/api/complaints/${id}/resolve`, { method: "POST" });
    notifyUI(`Complaint #${id} resolved`, "success");
    loadWardenDashboard();
  } catch (e) { notifyUI(e.message, "error"); }
};

window.escalateComplaint = async function (id) {
  try {
    await api(`/api/complaints/${id}/escalate`, { method: "POST" });
    notifyUI(`Complaint #${id} escalated to head warden`, "success");
    loadWardenDashboard();
  } catch (e) { notifyUI(e.message, "error"); }
};

window.sendHospital = async function (id) {
  try {
    await api(`/api/health/${id}/hospital`, { method: "POST" });
    notifyUI(`Health report #${id} marked for hospital`, "success");
    loadWardenDashboard();
  } catch (e) { notifyUI(e.message, "error"); }
};

// ================= PARENT DASHBOARD =================
async function loadParentDashboard() {
  try {
    const outpasses = await api("/api/outpass");
    // Parents see all outpasses that are not yet parent-approved (simple demo filter)
    const pending = outpasses.filter(o => !o.parent_approved);
    const el = document.getElementById("parentOutpassList");
    el.innerHTML = pending.length ? "" : "<div>No pending outpass requests.</div>";
    pending.forEach(o => {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;justify-content:space-between;gap:8px;margin-bottom:8px;align-items:center;";
      row.innerHTML = `<span>${esc(o.student)} → ${esc(o.destination)} (${esc(o.from_date)}–${esc(o.to_date)})</span>
                       <button class="button small" onclick="parentApprove(${o.id})">Approve</button>`;
      el.appendChild(row);
    });

    // Returned status list
    const approved = outpasses.filter(o => o.parent_approved);
    if (approved.length) {
      const returnedDiv = document.createElement("div");
      returnedDiv.style.marginTop = "12px";
      returnedDiv.innerHTML = "<h4>Approved outpasses</h4>";
      approved.forEach(o => {
        const row = document.createElement("div");
        row.style.cssText = "font-size:0.85rem;margin-bottom:6px;";
        row.innerHTML = `#${o.id} ${esc(o.student)} → ${esc(o.destination)} — 
          warden: ${o.warden_approved ? "✅" : "⏳"}, 
          returned: ${o.returned ? "✅" : "⏳"}
          ${!o.returned ? `<button class="button small" style="margin-left:8px;" onclick="parentReturnNotify(${o.id})">Mark returned</button>` : ""}`;
        returnedDiv.appendChild(row);
      });
      el.appendChild(returnedDiv);
    }
  } catch (e) {
    notifyUI("Parent dashboard error: " + e.message, "error");
  }
}

window.parentApprove = async function (id) {
  try {
    await api(`/api/outpass/${id}/parent_approve`, { method: "POST" });
    notifyUI(`Outpass #${id} approved — warden notified`, "success");
    loadParentDashboard();
  } catch (e) { notifyUI(e.message, "error"); }
};

window.parentReturnNotify = async function (id) {
  try {
    await api(`/api/outpass/${id}/return`, { method: "POST" });
    notifyUI(`Return notification for outpass #${id} sent to warden`, "success");
    loadParentDashboard();
  } catch (e) { notifyUI(e.message, "error"); }
};

// ================= AUTO-REFRESH STUDENT NOTIFICATIONS =================
setInterval(() => {
  if (currentUser && currentUser.role === "student") refreshNotifications();
}, 20000); // every 20s

// ================= INITIAL STATE =================
document.querySelector('.role-btn[data-role="student"]').click();
addChatMsg("🤖 Tip: I can segregate complaints. Try 'water leak complaint', 'menu', 'outpass', 'laundry'.", "bot");