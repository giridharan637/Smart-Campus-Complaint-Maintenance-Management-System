from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from extensions import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(150), unique=True, nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False, index=True)  # student | admin | staff
    department: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    phone: Mapped[str] = mapped_column(String(40), default="", nullable=False)
    specialty: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    # Relationships
    complaints: Mapped[list["Complaint"]] = relationship(
        back_populates="student",
        foreign_keys="Complaint.student_id",
        cascade="all, delete-orphan",
    )
    assignments_received: Mapped[list["Assignment"]] = relationship(
        back_populates="staff",
        foreign_keys="Assignment.staff_id",
    )
    assignments_made: Mapped[list["Assignment"]] = relationship(
        back_populates="assigner",
        foreign_keys="Assignment.assigned_by",
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "department": self.department,
            "phone": self.phone,
            "specialty": self.specialty,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    icon: Mapped[str] = mapped_column(String(40), default="tag", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    complaints: Mapped[list["Complaint"]] = relationship(back_populates="category")

    def to_dict(self, complaint_count: int | None = None) -> dict:
        data = {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "icon": self.icon,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if complaint_count is not None:
            data["complaint_count"] = complaint_count
        return data


class Complaint(Base):
    __tablename__ = "complaints"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    building: Mapped[str] = mapped_column(String(120), nullable=False)
    room_number: Mapped[str] = mapped_column(String(60), nullable=False)
    priority: Mapped[str] = mapped_column(String(20), default="Medium", nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(30), default="Submitted", nullable=False, index=True)
    image: Mapped[str | None] = mapped_column(String(255), nullable=True)
    resolution_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    internal_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    category: Mapped["Category"] = relationship(back_populates="complaints")
    student: Mapped["User"] = relationship(back_populates="complaints", foreign_keys=[student_id])
    assignments: Mapped[list["Assignment"]] = relationship(
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="Assignment.assigned_at.desc(), Assignment.id.desc()",
    )
    activity_logs: Mapped[list["ActivityLog"]] = relationship(
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="ActivityLog.created_at.desc(), ActivityLog.id.desc()",
    )

    @property
    def current_assignment(self) -> "Assignment | None":
        for assignment in self.assignments:
            if assignment.is_active:
                return assignment
        return None

    def to_dict(self, include_details: bool = False, include_internal: bool = False) -> dict:
        active = self.current_assignment
        data = {
            "id": self.id,
            "ticket_code": f"CMP-{self.id:04d}",
            "title": self.title,
            "description": self.description,
            "category_id": self.category_id,
            "category_name": self.category.name if self.category else "Uncategorized",
            "category_icon": self.category.icon if self.category else "tag",
            "student_id": self.student_id,
            "student_name": self.student.name if self.student else "Unknown",
            "student_email": self.student.email if self.student else "",
            "building": self.building,
            "room_number": self.room_number,
            "priority": self.priority,
            "status": self.status,
            "image": self.image,
            "image_url": f"/uploads/{self.image}" if self.image else None,
            "resolution_note": self.resolution_note,
            "accepted_at": self.accepted_at.isoformat() if self.accepted_at else None,
            "resolved_at": self.resolved_at.isoformat() if self.resolved_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "assigned_staff_id": active.staff_id if active else None,
            "assigned_staff_name": active.staff.name if active and active.staff else None,
            "assigned_staff_email": active.staff.email if active and active.staff else None,
            "assigned_staff_specialty": active.staff.specialty if active and active.staff else None,
            "assigned_at": active.assigned_at.isoformat() if active and active.assigned_at else None,
            "assigned_by_name": active.assigner.name if active and active.assigner else None,
        }
        if include_internal:
            data["internal_note"] = self.internal_note
        if include_details:
            logs = self.activity_logs
            if not include_internal:
                logs = [log for log in logs if log.action != "Internal Note Added"]
            data["activity_logs"] = [log.to_dict() for log in logs]
            data["assignments"] = [a.to_dict() for a in self.assignments]
        return data


class Assignment(Base):
    __tablename__ = "assignments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    complaint_id: Mapped[int] = mapped_column(ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True)
    staff_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    assigned_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    complaint: Mapped["Complaint"] = relationship(back_populates="assignments")
    staff: Mapped["User"] = relationship(back_populates="assignments_received", foreign_keys=[staff_id])
    assigner: Mapped["User"] = relationship(back_populates="assignments_made", foreign_keys=[assigned_by])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "complaint_id": self.complaint_id,
            "staff_id": self.staff_id,
            "staff_name": self.staff.name if self.staff else "Unknown",
            "assigned_by": self.assigned_by,
            "assigned_by_name": self.assigner.name if self.assigner else "System",
            "assigned_at": self.assigned_at.isoformat() if self.assigned_at else None,
            "is_active": self.is_active,
        }


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    complaint_id: Mapped[int | None] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"), nullable=True, index=True
    )
    actor: Mapped[str] = mapped_column(String(120), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(20), default="system", nullable=False)
    action: Mapped[str] = mapped_column(String(120), nullable=False)
    details: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False, index=True)

    complaint: Mapped["Complaint | None"] = relationship(back_populates="activity_logs")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "complaint_id": self.complaint_id,
            "ticket_code": f"CMP-{self.complaint_id:04d}" if self.complaint_id else None,
            "complaint_title": self.complaint.title if self.complaint else None,
            "actor": self.actor,
            "actor_role": self.actor_role,
            "action": self.action,
            "details": self.details,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
