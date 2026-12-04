# chatbot.py
from models import classify_complaint, add_complaint, CONTACTS, MENU, HOT_WATER_TIMINGS, EVENTS

def bot_reply(user_text: str, student_name: str = "student") -> dict:
    """
    Returns { "reply": str, "action": str|None, "data": dict|None }
    action values: "complaint_created", "menu", "contacts", "outpass_info", "health_info", None
    """
    t = user_text.lower().strip()

    # ---- greetings ----
    if any(w in t for w in ["hi", "hello", "hey"]):
        return {"reply": "Hey! I can help with complaints, mess menu, outpass, laundry, health, and contacts. What do you need?",
                "action": None, "data": None}

    # ---- complaint ----
    if any(w in t for w in ["complaint", "issue", "problem", "not working", "dirty", "leak", "food is", "taste"]):
        category = classify_complaint(t)
        c = add_complaint(student_name, user_text)
        return {
            "reply": f"✅ Complaint registered under **{category}**. Status: pending. "
                     f"Warden will be notified. If unresolved in 48h it escalates to Head Warden.",
            "action": "complaint_created",
            "data": c,
        }

    # ---- food feedback ----
    if any(w in t for w in ["food feedback", "feedback on food", "mess feedback", "taste was"]):
        c = add_complaint(student_name, "FOOD FEEDBACK: " + user_text)
        return {"reply": "📝 Food feedback recorded. Thank you!", "action": "complaint_created", "data": c}

    # ---- menu ----
    if any(w in t for w in ["menu", "what is for", "what's for", "breakfast", "lunch", "dinner", "snacks"]):
        reply = "Today's menu:\n"
        for meal, info in MENU.items():
            reply += f"• {meal.capitalize()}: {info['items']} ({info['start']}–{info['end']})\n"
        return {"reply": reply, "action": "menu", "data": MENU}

    # ---- hot water ----
    if "hot water" in t:
        return {"reply": f"💧 Hot water timings: {', '.join(HOT_WATER_TIMINGS)}", "action": None, "data": None}

    # ---- outpass ----
    if "outpass" in t or "leave" in t:
        return {"reply": "🚪 Outpass flow: 1) Student requests → 2) Parent approves → 3) Warden approves → "
                         "4) Show pass at gate → 5) After return, parent notifies warden.",
                "action": "outpass_info", "data": None}

    # ---- laundry ----
    if "laundry" in t:
        return {"reply": "🧺 Check the Laundry section on your dashboard for item-wise status.",
                "action": None, "data": None}

    # ---- health ----
    if any(w in t for w in ["health", "sick", "fever", "hospital", "unwell"]):
        return {"reply": "🏥 Use the Health Portal to report your sickness. Warden will see it and arrange hospital if needed.",
                "action": "health_info", "data": None}

    # ---- contacts ----
    if any(w in t for w in ["contact", "number", "warden number", "phone"]):
        lines = [f"• {k}: {v['name']} – {v['phone']}" for k, v in CONTACTS.items()]
        return {"reply": "📞 Important contacts:\n" + "\n".join(lines), "action": "contacts", "data": CONTACTS}

    # ---- events ----
    if any(w in t for w in ["event", "fest", "function"]):
        lines = [f"• {e['name']} on {e['date']}" for e in EVENTS]
        return {"reply": "🎉 Upcoming events:\n" + "\n".join(lines), "action": None, "data": EVENTS}

    # ---- fallback ----
    return {"reply": "I didn't quite get that. Try: 'complaint about water leak', 'menu', 'outpass', 'health', 'contacts'.",
            "action": None, "data": None}