# app.py
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from models import (
    USERS, CONTACTS, MENU, HOT_WATER_TIMINGS, EVENTS, LAUNDRY,
    COMPLAINTS, add_complaint, OUTPASSES, add_outpass,
    HEALTH_REPORTS, add_health_report, NOTIFICATIONS, notify,
)
from chatbot import bot_reply
import os

app = Flask(__name__, static_folder="static", static_url_path="")
CORS(app)

# ----------------- AUTH -----------------
@app.route("/api/login", methods=["POST"])
def login():
    data = request.json or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")
    user = USERS.get(username)
    if not user or user["password"] != password:
        return jsonify({"ok": False, "error": "Invalid credentials"}), 401
    return jsonify({
        "ok": True,
        "username": username,
        "role": user["role"],
        "name": user["name"],
        "phone": user.get("phone", ""),
        "child": user.get("child"),   # for parents
    })

# ----------------- STATIC / META -----------------
@app.route("/")
def home():
    return send_from_directory("static", "index.html")

@app.route("/api/meta")
def meta():
    """Everything a student dashboard needs on first load."""
    return jsonify({
        "menu": MENU,
        "hot_water": HOT_WATER_TIMINGS,
        "events": EVENTS,
        "contacts": CONTACTS,
        "notifications": [n for n in NOTIFICATIONS if n["role"] in ("student", "all")][-10:],
    })

# ----------------- COMPLAINTS -----------------
@app.route("/api/complaints", methods=["GET", "POST"])
def complaints():
    if request.method == "POST":
        data = request.json or {}
        student = data.get("student", "unknown")
        text = data.get("text", "").strip()
        if not text:
            return jsonify({"error": "text required"}), 400
        c = add_complaint(student, text)
        # notify warden
        notify("warden", f"New {c['category']} complaint from {student}: {text}")
        return jsonify({"ok": True, "complaint": c}), 201
    # GET – optional filter by student
    student = request.args.get("student")
    if student:
        return jsonify([c for c in COMPLAINTS if c["student"] == student])
    return jsonify(COMPLAINTS)

@app.route("/api/complaints/<int:cid>/resolve", methods=["POST"])
def resolve_complaint(cid):
    for c in COMPLAINTS:
        if c["id"] == cid:
            c["status"] = "resolved"
            notify("student", f"Your complaint #{cid} has been resolved.")
            return jsonify({"ok": True, "complaint": c})
    return jsonify({"error": "not found"}), 404

@app.route("/api/complaints/<int:cid>/escalate", methods=["POST"])
def escalate_complaint(cid):
    """Warden didn't act in time → escalate to head warden."""
    for c in COMPLAINTS:
        if c["id"] == cid:
            c["escalated"] = True
            notify("warden", f"Complaint #{cid} escalated to HEAD WARDEN.")
            return jsonify({"ok": True, "complaint": c})
    return jsonify({"error": "not found"}), 404

# ----------------- OUTPASS -----------------
@app.route("/api/outpass", methods=["GET", "POST"])
def outpass():
    if request.method == "POST":
        data = request.json or {}
        op = add_outpass(
            data.get("student", "unknown"),
            data.get("destination", ""),
            data.get("from_date", ""),
            data.get("to_date", ""),
        )
        notify("parent",  f"Outpass request from {op['student']} → {op['destination']}")
        notify("warden",  f"Outpass request (awaiting parent) from {op['student']}")
        return jsonify({"ok": True, "outpass": op}), 201
    return jsonify(OUTPASSES)

@app.route("/api/outpass/<int:oid>/parent_approve", methods=["POST"])
def parent_approve(oid):
    for op in OUTPASSES:
        if op["id"] == oid:
            op["parent_approved"] = True
            notify("warden", f"✅ Parent approved outpass #{oid} for {op['student']}. Awaiting your approval.")
            return jsonify({"ok": True, "outpass": op})
    return jsonify({"error": "not found"}), 404

@app.route("/api/outpass/<int:oid>/warden_approve", methods=["POST"])
def warden_approve(oid):
    for op in OUTPASSES:
        if op["id"] == oid:
            if not op["parent_approved"]:
                return jsonify({"error": "Parent must approve first"}), 400
            op["warden_approved"] = True
            notify("student", f"🎫 Outpass #{oid} APPROVED. Show at gate.")
            return jsonify({"ok": True, "outpass": op})
    return jsonify({"error": "not found"}), 404

@app.route("/api/outpass/<int:oid>/return", methods=["POST"])
def outpass_return(oid):
    for op in OUTPASSES:
        if op["id"] == oid:
            op["returned"] = True
            notify("warden", f"🔁 {op['student']} has RETURNED from outpass #{oid}.")
            return jsonify({"ok": True, "outpass": op})
    return jsonify({"error": "not found"}), 404

# ----------------- LAUNDRY -----------------
@app.route("/api/laundry")
def laundry():
    student = request.args.get("student")
    items = [l for l in LAUNDRY if not student or l["student"] == student]
    return jsonify(items)

# ----------------- HEALTH -----------------
@app.route("/api/health", methods=["GET", "POST"])
def health():
    if request.method == "POST":
        data = request.json or {}
        h = add_health_report(data.get("student", "unknown"), data.get("issue", "").strip())
        notify("warden", f"🏥 Health report from {h['student']}: {h['issue']}")
        return jsonify({"ok": True, "health": h}), 201
    return jsonify(HEALTH_REPORTS)

@app.route("/api/health/<int:hid>/hospital", methods=["POST"])
def send_hospital(hid):
    for h in HEALTH_REPORTS:
        if h["id"] == hid:
            h["status"] = "hospital_sent"
            notify("student", f"🏥 You have been sent to hospital for report #{hid}.")
            return jsonify({"ok": True, "health": h})
    return jsonify({"error": "not found"}), 404

# ----------------- NOTIFICATIONS -----------------
@app.route("/api/notifications")
def notifications():
    role = request.args.get("role", "student")
    items = [n for n in NOTIFICATIONS if n["role"] in (role, "all")][-20:]
    return jsonify(items)

# ----------------- CHATBOT -----------------
@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.json or {}
    text = data.get("message", "").strip()
    student = data.get("student", "student")
    if not text:
        return jsonify({"error": "message required"}), 400
    result = bot_reply(text, student)
    return jsonify({"ok": True, **result})

# ----------------- MESS STATUS (dynamic) -----------------
@app.route("/api/mess/status")
def mess_status():
    """Very small helper that tells whether mess is currently open."""
    from datetime import datetime
    now = datetime.now().strftime("%H:%M")
    open_sessions = []
    for meal, info in MENU.items():
        if info["start"] <= now <= info["end"]:
            open_sessions.append(meal)
    return jsonify({
        "open": bool(open_sessions),
        "sessions_open": open_sessions,
        "menu": MENU,
        "hot_water": HOT_WATER_TIMINGS,
    })

if __name__ == "__main__":
    os.makedirs("static", exist_ok=True)
    app.run(debug=True, port=5000)