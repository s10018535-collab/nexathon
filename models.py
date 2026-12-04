# models.py
from datetime import datetime, time

# ---------- USERS ----------
USERS = {
    "student1": {"password": "pass123", "role": "student", "name": "Rahul", "phone": "+91 90000 11111"},
    "student2": {"password": "pass123", "role": "student", "name": "Priya", "phone": "+91 90000 22222"},
    "warden1":  {"password": "warden123", "role": "warden", "name": "Mr. Sharma", "phone": "+91 98765 43210"},
    "parent1":  {"password": "parent123", "role": "parent", "name": "Mr. Rahul Sr.", "child": "Rahul", "phone": "+91 90000 33333"},
    "parent2":  {"password": "parent123", "role": "parent", "name": "Mrs. Priya's Mom", "child": "Priya", "phone": "+91 90000 44444"},
}

# ---------- CONTACTS ----------
CONTACTS = {
    "warden":     {"name": "Mr. Sharma", "phone": "+91 98765 43210"},
    "head_warden":{"name": "Mr. Verma",  "phone": "+91 99887 76655"},
    "medical":    {"name": "Dr. Mehta",  "phone": "+91 98765 43211"},
    "maintenance":{"name": "Mr. Rao",    "phone": "+91 98765 43212"},
    "laundry":    {"name": "Laundry Desk","phone": "+91 98765 43213"},
    "mess":       {"name": "Mess Manager","phone": "+91 98765 43214"},
}

# ---------- MESS MENU ----------
MENU = {
    "breakfast": {"items": "Poha, Boiled eggs, Tea", "start": "07:30", "end": "09:30"},
    "lunch":     {"items": "Rajma chawal, Roti, Salad", "start": "12:00", "end": "14:30"},
    "snacks":    {"items": "Samosa, Coffee", "start": "16:30", "end": "17:30"},
    "dinner":    {"items": "Paneer butter masala, Roti, Rice", "start": "19:00", "end": "21:30"},
}

HOT_WATER_TIMINGS = ["06:00–09:00", "18:00–21:00"]

EVENTS = [
    {"name": "Hostel Night", "date": "25 Mar"},
    {"name": "Sports Meet",  "date": "2 Apr"},
    {"name": "Cultural Fest","date": "15 Apr"},
]

# ---------- COMPLAINTS ----------
# each complaint: {id, student, category, text, status, escalated, created}
COMPLAINTS = []
_complaint_counter = 0

CATEGORIES = ["food", "cleaning", "laundry", "water", "maintenance", "other"]

def classify_complaint(text: str) -> str:
    t = text.lower()
    if any(w in t for w in ["food", "mess", "taste", "meal"]):        return "food"
    if any(w in t for w in ["clean", "dirty", "hygiene", "sweep"]):   return "cleaning"
    if any(w in t for w in ["laundry", "clothes", "wash"]):           return "laundry"
    if any(w in t for w in ["water", "leak", "tap", "pipe"]):         return "water"
    if any(w in t for w in ["light", "fan", "door", "broken"]):       return "maintenance"
    return "other"

def add_complaint(student: str, text: str):
    global _complaint_counter
    _complaint_counter += 1
    c = {
        "id": _complaint_counter,
        "student": student,
        "category": classify_complaint(text),
        "text": text,
        "status": "pending",      # pending | in_progress | resolved
        "escalated": False,
        "created": datetime.now().isoformat(timespec="seconds"),
    }
    COMPLAINTS.append(c)
    return c

# ---------- OUTPASS ----------
# each outpass: {id, student, destination, from_date, to_date,
#                parent_approved, warden_approved, returned, created}
OUTPASSES = []
_outpass_counter = 0

def add_outpass(student, destination, from_date, to_date):
    global _outpass_counter
    _outpass_counter += 1
    op = {
        "id": _outpass_counter,
        "student": student,
        "destination": destination,
        "from_date": from_date,
        "to_date": to_date,
        "parent_approved": False,
        "warden_approved": False,
        "returned": False,
        "created": datetime.now().isoformat(timespec="seconds"),
    }
    OUTPASSES.append(op)
    return op

# ---------- LAUNDRY ----------
LAUNDRY = [
    {"id": 1, "student": "Rahul", "items": "2 shirts, 1 trouser", "given": "2026-12-02", "status": "ready"},
    {"id": 2, "student": "Priya", "items": "1 bedsheet, 2 towels", "given": "2026-12-03", "status": "washing"},
]

# ---------- HEALTH ----------
HEALTH_REPORTS = []
_health_counter = 0

def add_health_report(student, issue):
    global _health_counter
    _health_counter += 1
    h = {
        "id": _health_counter,
        "student": student,
        "issue": issue,
        "status": "reported",     # reported | hospital_sent | resolved
        "created": datetime.now().isoformat(timespec="seconds"),
    }
    HEALTH_REPORTS.append(h)
    return h

# ---------- NOTIFICATIONS ----------
NOTIFICATIONS = []   # {id, role, message, created}
_notif_counter = 0

def notify(role, message):
    global _notif_counter
    _notif_counter += 1
    n = {
        "id": _notif_counter,
        "role": role,          # "student" | "warden" | "parent" | "all"
        "message": message,
        "created": datetime.now().isoformat(timespec="seconds"),
    }
    NOTIFICATIONS.append(n)
    return n