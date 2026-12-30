from contextlib import contextmanager
from datetime import timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from models import ActivityLog, Assignment, Category, Complaint, User, utcnow

try:
    import fcntl
except ImportError:  # Windows
    fcntl = None

try:
    import msvcrt
except ImportError:  # POSIX
    msvcrt = None


@contextmanager
def _seed_file_lock(lock_dir: Path | None):
    """Cross-process lock ensuring only one process seeds SQLite at a time."""
    if lock_dir is None:
        yield
        return

    lock_dir.mkdir(parents=True, exist_ok=True)
    lock_path = lock_dir / ".seed.lock"
    fh = open(lock_path, "a+")
    locked = False
    try:
        if fcntl is not None:
            fcntl.flock(fh.fileno(), fcntl.LOCK_EX)
            locked = True
        elif msvcrt is not None:
            fh.seek(0)
            try:
                msvcrt.locking(fh.fileno(), msvcrt.LK_LOCK, 1)
                locked = True
            except OSError:
                pass
        yield
    finally:
        if locked:
            try:
                if fcntl is not None:
                    fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
                elif msvcrt is not None:
                    fh.seek(0)
                    msvcrt.locking(fh.fileno(), msvcrt.LK_UNLCK, 1)
            except OSError:
                pass
        fh.close()


def _get_or_create_user(db, data: dict) -> User:
    """Safely fetch an existing user by email or insert without duplicating."""
    email = data["email"].strip().lower()
    existing = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing:
        return existing

    payload = {**data, "email": email}
    try:
        with db.begin_nested():
            user = User(**payload)
            db.add(user)
            db.flush()
        return user
    except IntegrityError:
        # Another process inserted the same email concurrently; fetch existing row.
        existing = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if existing:
            return existing
        raise


def _get_or_create_category(db, name: str, description: str, icon: str) -> Category:
    """Safely fetch an existing category by name or insert without duplicating."""
    existing = db.execute(select(Category).where(Category.name == name)).scalar_one_or_none()
    if existing:
        return existing

    try:
        with db.begin_nested():
            cat = Category(name=name, description=description, icon=icon)
            db.add(cat)
            db.flush()
        return cat
    except IntegrityError:
        existing = db.execute(select(Category).where(Category.name == name)).scalar_one_or_none()
        if existing:
            return existing
        raise


def seed_demo_data(db, lock_dir: Path | None = None) -> None:
    """Idempotently and safely populate demo users, categories, complaints, and logs.

    - Never duplicates users, categories, or sample complaints.
    - Preserves all existing user data and complaint records.
    - Uses a cross-process file lock and savepoints so concurrent calls cannot crash.
    """
    with _seed_file_lock(lock_dir):
        try:
            _seed_demo_data_locked(db)
            db.commit()
        except Exception:
            db.rollback()
            raise


def _seed_demo_data_locked(db) -> None:
    now = utcnow()

    # 1. Users (checked individually by normalized email)
    seed_users = [
        {
            "name": "Aarav Mehta",
            "email": "student@campus.demo",
            "role": "student",
            "department": "Computer Science & Engineering",
            "phone": "+91 98765 11001",
            "specialty": "Year 3 · B.Tech",
        },
        {
            "name": "Priya Sharma",
            "email": "priya.student@campus.demo",
            "role": "student",
            "department": "Electronics & Communication",
            "phone": "+91 98765 11002",
            "specialty": "Year 2 · B.Tech",
        },
        {
            "name": "Rohan Verma",
            "email": "rohan.student@campus.demo",
            "role": "student",
            "department": "Mechanical Engineering",
            "phone": "+91 98765 11003",
            "specialty": "Year 4 · B.Tech",
        },
        {
            "name": "Dr. Kavita Nair",
            "email": "admin@campus.demo",
            "role": "admin",
            "department": "Campus Operations & Facilities",
            "phone": "+91 98765 20001",
            "specialty": "Operations Director",
        },
        {
            "name": "Vikram Singh",
            "email": "staff@campus.demo",
            "role": "staff",
            "department": "Facilities Maintenance",
            "phone": "+91 98765 30001",
            "specialty": "Electrical & Power Systems",
        },
        {
            "name": "Neha Kulkarni",
            "email": "neha.staff@campus.demo",
            "role": "staff",
            "department": "Facilities Maintenance",
            "phone": "+91 98765 30002",
            "specialty": "Plumbing & HVAC",
        },
        {
            "name": "Arjun Nair",
            "email": "arjun.staff@campus.demo",
            "role": "staff",
            "department": "IT Infrastructure",
            "phone": "+91 98765 30003",
            "specialty": "Networking & AV Systems",
        },
        {
            "name": "Sanjay Patel",
            "email": "sanjay.staff@campus.demo",
            "role": "staff",
            "department": "Civil Works",
            "phone": "+91 98765 30004",
            "specialty": "Furniture, Doors & Civil",
        },
    ]

    users_by_email: dict[str, User] = {}
    for item in seed_users:
        user = _get_or_create_user(db, item)
        users_by_email[user.email] = user

    # 2. Categories (checked individually by name)
    seed_categories = [
        ("Electrical", "Power outlets, lighting fixtures, circuit breakers, fans, and smart boards.", "zap"),
        ("Plumbing", "Leaking taps, washroom drainage, water coolers, and pipe repairs.", "droplets"),
        ("HVAC & Cooling", "Air conditioning units, ventilation ducts, thermostats, and chillers.", "wind"),
        ("IT & Network", "Campus Wi-Fi, Ethernet ports, projectors, and lab workstation issues.", "wifi"),
        ("Furniture & Civil", "Broken desks, chairs, door locks, windows, and flooring defects.", "armchair"),
        ("Cleanliness & Safety", "Sanitation, waste disposal, corridor hazards, and fire safety checks.", "shield-check"),
    ]

    cats_by_name: dict[str, Category] = {}
    for name, desc, icon in seed_categories:
        cat = _get_or_create_category(db, name, desc, icon)
        cats_by_name[cat.name] = cat

    # Flush users & categories cleanly before checking complaints
    db.flush()

    # 3. Complaints (preserve existing records — only seed when complaints table is empty)
    has_complaints = db.execute(select(Complaint.id).limit(1)).first()
    if has_complaints:
        return

    admin = users_by_email["admin@campus.demo"]
    student_main = users_by_email["student@campus.demo"]
    student_priya = users_by_email["priya.student@campus.demo"]
    student_rohan = users_by_email["rohan.student@campus.demo"]

    staff_vikram = users_by_email["staff@campus.demo"]
    staff_neha = users_by_email["neha.staff@campus.demo"]
    staff_arjun = users_by_email["arjun.staff@campus.demo"]
    staff_sanjay = users_by_email["sanjay.staff@campus.demo"]

    sample_complaints = [
        {
            "title": "Flickering LED panel lights in CSE Lab 3",
            "description": "Four ceiling LED panels in the front row flicker continuously during lectures, causing eye strain and projector glare.",
            "category": "Electrical",
            "student": student_main,
            "building": "Engineering Lab Complex",
            "room_number": "EL-304",
            "priority": "High",
            "status": "In Progress",
            "staff": staff_vikram,
            "accepted": True,
            "days_ago": 3,
            "internal_note": "Spare 40W driver modules requested from store room.",
            "work_note": "Isolated faulty driver on panels 2 and 3. Replacement in progress.",
        },
        {
            "title": "Power sockets dead along row 4 desk strip",
            "description": "None of the six AC power sockets along row 4 supply electricity. Students cannot charge laptops during exams.",
            "category": "Electrical",
            "student": student_main,
            "building": "Academic Block A",
            "room_number": "A-208",
            "priority": "Critical",
            "status": "Assigned",
            "staff": staff_vikram,
            "accepted": False,
            "days_ago": 1,
            "internal_note": "Flagged urgent before Friday mid-semester lab practical.",
        },
        {
            "title": "AC thermostat stuck at 29°C in Reading Hall",
            "description": "The central cooling control panel on the east wall is unresponsive and the hall feels humid throughout the afternoon.",
            "category": "HVAC & Cooling",
            "student": student_main,
            "building": "Central Library",
            "room_number": "LIB-2F-East",
            "priority": "High",
            "status": "Submitted",
            "staff": None,
            "accepted": False,
            "days_ago": 0,
        },
        {
            "title": "Water cooler leaking outside corridor washroom",
            "description": "A steady puddle forms beneath the second-floor water dispenser creating a slip hazard for students walking past.",
            "category": "Plumbing",
            "student": student_main,
            "building": "Hostel North",
            "room_number": "HN-212 Corridor",
            "priority": "Medium",
            "status": "Resolved",
            "staff": staff_neha,
            "accepted": True,
            "days_ago": 8,
            "resolved_days_ago": 6,
            "resolution_note": "Replaced cracked inlet PVC elbow valve and sealed drain coupling. Floor dried and pressure-tested for 30 minutes.",
        },
        {
            "title": "Wi-Fi access point drops every 10 minutes",
            "description": "Devices connected to Campus-Net in the north study wing lose DHCP lease repeatedly during peak hours.",
            "category": "IT & Network",
            "student": student_main,
            "building": "Central Library",
            "room_number": "LIB-301",
            "priority": "High",
            "status": "In Progress",
            "staff": staff_arjun,
            "accepted": True,
            "days_ago": 4,
            "work_note": "Firmware updated on AP-N3; monitoring packet loss before closing.",
        },
        {
            "title": "Broken hinge on classroom lectern door",
            "description": "The wooden cabinet door under the smart lectern hangs loose and blocks HDMI cable access.",
            "category": "Furniture & Civil",
            "student": student_main,
            "building": "Academic Block B",
            "room_number": "B-105",
            "priority": "Low",
            "status": "Resolved",
            "staff": staff_sanjay,
            "accepted": True,
            "days_ago": 11,
            "resolved_days_ago": 9,
            "resolution_note": "Installed two heavy-duty stainless hinges and reinforced mounting plate.",
        },
        {
            "title": "Request to install personal coffee machine in dorm",
            "description": "Would like campus maintenance to run a dedicated high-wattage line for a personal espresso machine in my hostel room.",
            "category": "Electrical",
            "student": student_main,
            "building": "Hostel North",
            "room_number": "HN-309",
            "priority": "Low",
            "status": "Rejected",
            "staff": None,
            "accepted": False,
            "days_ago": 6,
            "internal_note": "Declined per hostel fire safety policy prohibiting high-wattage appliances in rooms.",
        },
        {
            "title": "Smart projector HDMI port shows no signal",
            "description": "Switching from VGA to HDMI produces a blank screen across three different student laptops.",
            "category": "IT & Network",
            "student": student_priya,
            "building": "Academic Block A",
            "room_number": "A-112",
            "priority": "Medium",
            "status": "Assigned",
            "staff": staff_arjun,
            "accepted": True,
            "days_ago": 2,
        },
        {
            "title": "Corridor emergency exit sign bulb burnt out",
            "description": "The illuminated exit sign near the west stairwell is completely dark after sunset.",
            "category": "Cleanliness & Safety",
            "student": student_priya,
            "building": "Auditorium Hall",
            "room_number": "AUD-West-Exit",
            "priority": "Critical",
            "status": "Assigned",
            "staff": staff_vikram,
            "accepted": True,
            "days_ago": 2,
            "internal_note": "High safety compliance priority.",
        },
        {
            "title": "Low water pressure in third-floor washbasin",
            "description": "Two faucets on the left side trickle water slowly making them unusable between classes.",
            "category": "Plumbing",
            "student": student_priya,
            "building": "Academic Block B",
            "room_number": "B-3F-Washroom",
            "priority": "Medium",
            "status": "In Progress",
            "staff": staff_neha,
            "accepted": True,
            "days_ago": 5,
            "work_note": "Cleared mineral deposits from aerators; checking main riser valve next.",
        },
        {
            "title": "Damaged ceiling fan regulator sparking softly",
            "description": "Turning the wall regulator above speed 3 emits a slight buzzing sound and spark odor.",
            "category": "Electrical",
            "student": student_rohan,
            "building": "Hostel South",
            "room_number": "HS-114",
            "priority": "Critical",
            "status": "Resolved",
            "staff": staff_vikram,
            "accepted": True,
            "days_ago": 10,
            "resolved_days_ago": 9,
            "resolution_note": "Replaced faulty step regulator with new fire-retardant modular dimmer and inspected junction box wiring.",
        },
        {
            "title": "Two loose auditorium seats in row G",
            "description": "Seats G-14 and G-15 rock backward when occupied and need floor anchor bolts tightened.",
            "category": "Furniture & Civil",
            "student": student_rohan,
            "building": "Auditorium Hall",
            "room_number": "AUD-G14",
            "priority": "Medium",
            "status": "Submitted",
            "staff": None,
            "accepted": False,
            "days_ago": 1,
        },
        {
            "title": "Exhaust fan rattling loudly in cafeteria kitchen",
            "description": "Vibration noise from the main exhaust unit is audible throughout the student dining seating area.",
            "category": "HVAC & Cooling",
            "student": student_rohan,
            "building": "Student Union & Cafeteria",
            "room_number": "CAF-Kitchen",
            "priority": "High",
            "status": "Resolved",
            "staff": staff_neha,
            "accepted": True,
            "days_ago": 12,
            "resolved_days_ago": 10,
            "resolution_note": "Balanced fan impeller blades, tightened belt tension, and replaced worn rubber damping mounts.",
        },
        {
            "title": "Basketball court floodlight tower #2 offline",
            "description": "One of the four outdoor floodlights stays off after 6 PM, leaving the south half dimly lit.",
            "category": "Electrical",
            "student": student_priya,
            "building": "Sports & Recreation Center",
            "room_number": "Court-Outer-2",
            "priority": "Medium",
            "status": "Resolved",
            "staff": staff_vikram,
            "accepted": True,
            "days_ago": 7,
            "resolved_days_ago": 5,
            "resolution_note": "Reset tripped RCCB in outdoor feeder panel and replaced corroded weatherproof connector.",
        },
    ]

    for item in sample_complaints:
        created_at = now - timedelta(days=item["days_ago"], hours=3)
        resolved_at = (
            now - timedelta(days=item["resolved_days_ago"], hours=1)
            if item["status"] == "Resolved" and "resolved_days_ago" in item
            else None
        )
        accepted_at = created_at + timedelta(hours=5) if item.get("accepted") else None

        updated_at = resolved_at or (
            created_at + timedelta(hours=10) if item["status"] in ("In Progress", "Rejected") else created_at + timedelta(hours=2)
        )

        complaint = Complaint(
            title=item["title"],
            description=item["description"],
            category_id=cats_by_name[item["category"]].id,
            student_id=item["student"].id,
            building=item["building"],
            room_number=item["room_number"],
            priority=item["priority"],
            status=item["status"],
            internal_note=item.get("internal_note", ""),
            resolution_note=item.get("resolution_note", ""),
            accepted_at=accepted_at,
            resolved_at=resolved_at,
            created_at=created_at,
            updated_at=updated_at,
        )
        db.add(complaint)
        db.flush()

        # Submission log
        db.add(
            ActivityLog(
                complaint_id=complaint.id,
                actor=item["student"].name,
                actor_role="student",
                action="Complaint Submitted",
                details=f"Reported {item['priority']} priority issue in {item['building']}, {item['room_number']}.",
                created_at=created_at,
            )
        )

        if item.get("internal_note"):
            db.add(
                ActivityLog(
                    complaint_id=complaint.id,
                    actor=admin.name,
                    actor_role="admin",
                    action="Internal Note Added",
                    details=item["internal_note"],
                    created_at=created_at + timedelta(hours=1),
                )
            )

        if item["status"] == "Rejected":
            db.add(
                ActivityLog(
                    complaint_id=complaint.id,
                    actor=admin.name,
                    actor_role="admin",
                    action="Status Updated",
                    details="Complaint marked as Rejected per hostel electrical safety guidelines.",
                    created_at=created_at + timedelta(hours=6),
                )
            )

        staff_member = item.get("staff")
        if staff_member:
            db.add(
                Assignment(
                    complaint_id=complaint.id,
                    staff_id=staff_member.id,
                    assigned_by=admin.id,
                    assigned_at=created_at + timedelta(hours=2),
                    is_active=True,
                )
            )
            db.add(
                ActivityLog(
                    complaint_id=complaint.id,
                    actor=admin.name,
                    actor_role="admin",
                    action="Staff Assigned",
                    details=f"Assigned to {staff_member.name} ({staff_member.specialty}).",
                    created_at=created_at + timedelta(hours=2),
                )
            )

            if item.get("accepted"):
                db.add(
                    ActivityLog(
                        complaint_id=complaint.id,
                        actor=staff_member.name,
                        actor_role="staff",
                        action="Task Accepted",
                        details="Maintenance technician accepted the task and scheduled site visit.",
                        created_at=accepted_at,
                    )
                )

            if item["status"] in ("In Progress", "Resolved"):
                db.add(
                    ActivityLog(
                        complaint_id=complaint.id,
                        actor=staff_member.name,
                        actor_role="staff",
                        action="Status Updated",
                        details="Status changed to In Progress — work started on-site.",
                        created_at=accepted_at + timedelta(hours=2),
                    )
                )

            if item.get("work_note"):
                db.add(
                    ActivityLog(
                        complaint_id=complaint.id,
                        actor=staff_member.name,
                        actor_role="staff",
                        action="Work Note Added",
                        details=item["work_note"],
                        created_at=accepted_at + timedelta(hours=5),
                    )
                )

            if item["status"] == "Resolved" and resolved_at:
                db.add(
                    ActivityLog(
                        complaint_id=complaint.id,
                        actor=staff_member.name,
                        actor_role="staff",
                        action="Task Resolved",
                        details=item.get("resolution_note", "Issue resolved and verified."),
                        created_at=resolved_at,
                    )
                )
