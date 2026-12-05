"""CAMPUS NEST - Hostel Outpass & Care portal (Flask + SQLite)."""
import sqlite3, json, random
from datetime import datetime
from flask import Flask, request, session, jsonify, send_file

app = Flask(__name__)
app.secret_key = "campus-nest-demo"
DB = "campus.db"
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

def q(sql, a=(), one=False):
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
    cur = c.execute(sql, a); rows = [dict(r) for r in cur.fetchall()]
    c.commit(); c.close()
    return (rows[0] if rows else None) if one else rows

def now(): return datetime.now().strftime("%d %b %Y, %I:%M %p")
def note(msg, role=None, uid=None): q("INSERT INTO notes(role,uid,msg,at) VALUES(?,?,?,?)", (role, uid, msg, now()))
def kv(k, v=None):
    if v is None:
        r = q("SELECT v FROM kv WHERE k=?", (k,), True); return json.loads(r["v"]) if r else None
    q("INSERT OR REPLACE INTO kv VALUES(?,?)", (k, json.dumps(v)))

def init():
    q("CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, role, name, phone, pw, ward, gender)")
    q("CREATE TABLE IF NOT EXISTS outpass(id INTEGER PRIMARY KEY AUTOINCREMENT, sid, sname, reason, dest, leave_at, return_on, status, code, left_at, back_at, created)")
    q("CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY AUTOINCREMENT, role, uid, msg, at)")
    q("CREATE TABLE IF NOT EXISTS kv(k PRIMARY KEY, v)")
    q("CREATE TABLE IF NOT EXISTS laundry(sid PRIMARY KEY, status, at)")
    q("CREATE TABLE IF NOT EXISTS health(id INTEGER PRIMARY KEY AUTOINCREMENT, sid, sname, issue, status, at)")
    if q("SELECT 1 FROM users"): return
    U = [("24CS1042", "student", "Ravi Kumar", "9000000001", "1234", None, "boys"),
         ("24CS2077", "student", "Ananya Reddy", "9000000002", "1234", None, "girls"),
         ("24EC1015", "student", "Sai Teja", "9000000003", "1234", None, "boys"),
         ("PAR-1042", "parent", "Mr. Kumar (Ravi's father)", "9100000001", "1234", "24CS1042", None),
         ("PAR-2077", "parent", "Mrs. Reddy (Ananya's mother)", "9100000002", "1234", "24CS2077", None),
         ("PAR-1015", "parent", "Mr. Teja (Sai's father)", "9100000003", "1234", "24EC1015", None),
         ("WRD-B01", "warden", "Boys Warden - Mr. Srinivas", "9200000001", "1234", None, "boys"),
         ("WRD-G01", "warden", "Girls Warden - Mrs. Lakshmi", "9200000002", "1234", None, "girls")]
    for u in U: q("INSERT INTO users VALUES(?,?,?,?,?,?,?)", u)
    m = {"breakfast": "Idli, Sambar, Chutney", "lunch": "Rice, Dal, Veg Curry, Curd",
         "snacks": "Tea & Samosa", "dinner": "Chapati, Paneer Curry, Rice"}
    kv("menu", {d: dict(m) for d in DAYS})
    kv("timings", {"Breakfast": "7:30 AM - 9:00 AM", "Lunch": "12:30 PM - 2:00 PM",
                   "Snacks": "5:00 PM - 5:30 PM", "Dinner": "7:30 PM - 9:00 PM"})
    kv("hotwater", {"on": False, "slot": "5:00 AM - 8:00 AM & 6:00 PM - 8:00 PM"})
    kv("contacts", [{"name": "Boys Warden - Mr. Srinivas", "phone": "9200000001"},
                    {"name": "Girls Warden - Mrs. Lakshmi", "phone": "9200000002"},
                    {"name": "Hostel Head (Main Management) - Dr. Rao", "phone": "9200000099"}])

init()

def me(): return q("SELECT * FROM users WHERE id=?", (session.get("uid"),), True)
def need(*roles):
    u = me()
    return u if u and u["role"] in roles else None

@app.route("/")
def index(): return send_file("index.html")

@app.route("/static/style.css")
def stylesheet(): return send_file("style.css")

@app.route("/static/app.js")
def javascript(): return send_file("app.js")

@app.post("/api/login")
def login():
    d = request.json; u = q("SELECT * FROM users WHERE id=? AND role=?", (d.get("id", "").strip().upper(), d.get("role")), True)
    if not u or u["phone"] != d.get("phone", "").strip() or u["pw"] != d.get("pw"):
        return jsonify(error="Invalid ID, phone number or password"), 401
    session["uid"] = u["id"]; return jsonify(ok=True)

@app.post("/api/logout")
def logout(): session.clear(); return jsonify(ok=True)

@app.get("/api/state")
def state():
    u = me()
    if not u: return jsonify(error="login"), 401
    r = u["role"]; s = {"user": {k: u[k] for k in ("id", "role", "name", "gender")}}
    if r == "student": op = q("SELECT * FROM outpass WHERE sid=? ORDER BY id DESC", (u["id"],))
    elif r == "parent": op = q("SELECT * FROM outpass WHERE sid=? ORDER BY id DESC", (u["ward"],))
    else: op = q("SELECT * FROM outpass ORDER BY id DESC")
    s["outpasses"] = op
    s["notes"] = q("SELECT * FROM notes WHERE (role=? AND uid IS NULL) OR uid=? ORDER BY id DESC LIMIT 15", (r, u["id"]))
    for k in ("menu", "timings", "hotwater", "contacts"): s[k] = kv(k)
    sid = u["id"] if r == "student" else u["ward"]
    if r == "warden":
        s["students"] = q("SELECT id,name FROM users WHERE role='student'")
        s["laundry"] = q("SELECT l.*,u.name FROM laundry l JOIN users u ON u.id=l.sid")
        s["health"] = q("SELECT * FROM health ORDER BY id DESC")
    else:
        s["laundry"] = q("SELECT * FROM laundry WHERE sid=?", (sid,))
        s["health"] = q("SELECT * FROM health WHERE sid=? ORDER BY id DESC", (sid,))
    return jsonify(s)

@app.post("/api/outpass")
def outpass():
    u = need("student"); d = request.json
    if not u: return jsonify(error="forbidden"), 403
    q("INSERT INTO outpass(sid,sname,reason,dest,leave_at,return_on,status,created) VALUES(?,?,?,?,?,?,?,?)",
      (u["id"], u["name"], d["reason"], d["dest"], d["leave_at"], d["return_on"], "Waiting for parent", now()))
    p = q("SELECT id FROM users WHERE ward=?", (u["id"],), True)
    note(f"{u['name']} requested an outpass to {d['dest']}. Please approve or reject.", None, p["id"])
    note(f"New outpass request from {u['name']} (waiting for parent approval).", "warden")
    return jsonify(ok=True)

@app.post("/api/outpass/<int:i>/<act>")
def outpass_act(i, act):
    u = need("parent", "warden"); o = q("SELECT * FROM outpass WHERE id=?", (i,), True)
    if not u or not o: return jsonify(error="forbidden"), 403
    if u["role"] == "parent" and act in ("approve", "reject") and o["sid"] == u["ward"]:
        if act == "approve":
            q("UPDATE outpass SET status='Approved', code=? WHERE id=?", ("NEST-%04d" % random.randint(0, 9999), i))
            note(f"Outpass APPROVED by parent. {o['sname']} leaves {o['leave_at'].replace('T', ' ')}, returns {o['return_on']}.", "warden")
            note("Your outpass is approved and issued! Show it at the gate.", None, o["sid"])
        else:
            q("UPDATE outpass SET status='Rejected' WHERE id=?", (i,))
            note("Your outpass was rejected by your parent.", None, o["sid"])
    elif u["role"] == "warden" and act in ("left", "back") and o["status"] in ("Approved", "Left campus"):
        if act == "left":
            q("UPDATE outpass SET status='Left campus', left_at=? WHERE id=?", (now(), i))
            note(f"{o['sname']} left the campus at {now()}. Expected return: {o['return_on']}.", None, "PAR-" + o["sid"][-4:])
        else:
            q("UPDATE outpass SET status='Returned', back_at=? WHERE id=?", (now(), i))
            note(f"{o['sname']} has returned to the hostel.", None, "PAR-" + o["sid"][-4:])
    return jsonify(ok=True)

@app.post("/api/health")
def health():
    u = need("student"); d = request.json
    q("INSERT INTO health(sid,sname,issue,status,at) VALUES(?,?,?,?,?)", (u["id"], u["name"], d["issue"], "Reported", now()))
    note(f"SICK: {u['name']} reported: {d['issue']}. Arrange vehicle.", "warden")
    return jsonify(ok=True)

@app.post("/api/health/<int:i>")
def health_act(i):
    if not need("warden"): return jsonify(error="forbidden"), 403
    h = q("SELECT * FROM health WHERE id=?", (i,), True)
    q("UPDATE health SET status='Vehicle sent to hospital' WHERE id=?", (i,))
    note("Hostel vehicle is on the way to take you to the hospital.", None, h["sid"])
    note(f"{h['sname']} is being taken to the hospital by the hostel vehicle.", None, "PAR-" + h["sid"][-4:])
    return jsonify(ok=True)

@app.post("/api/menu")
def menu():
    if not need("warden"): return jsonify(error="forbidden"), 403
    d = request.json; m = kv("menu"); m[d["day"]][d["meal"]] = d["item"]; kv("menu", m)
    note(f"Menu updated: {d['day']} {d['meal']} - {d['item']}", "student"); return jsonify(ok=True)

@app.post("/api/foodready")
def foodready():
    if not need("warden"): return jsonify(error="forbidden"), 403
    meal = request.json["meal"]; note(f"{meal} is READY to serve. Timing: {kv('timings')[meal]}", "student"); return jsonify(ok=True)

@app.post("/api/hotwater")
def hotwater():
    if not need("warden"): return jsonify(error="forbidden"), 403
    h = kv("hotwater"); h["on"] = not h["on"]; kv("hotwater", h)
    note("Hot water is now " + ("ON" if h["on"] else "OFF"), "student"); return jsonify(ok=True)

@app.post("/api/laundry")
def laundry():
    if not need("warden"): return jsonify(error="forbidden"), 403
    d = request.json; q("INSERT OR REPLACE INTO laundry VALUES(?,?,?)", (d["sid"], d["status"], now()))
    if d["status"] == "Ready for pickup": note("Your washed clothes are ready. Collect them from the laundry.", None, d["sid"])
    return jsonify(ok=True)

if __name__ == "__main__":
    app.run(debug=True)