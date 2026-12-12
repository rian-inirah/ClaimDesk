"""SQLAlchemy models — ClaimDesk schema (M1).

Seven tables: policies, garages, claims, estimate_items, claim_events, photos,
notifications. All timestamps are naive IST strings, matching the kit data.
"""
from sqlalchemy import Boolean, ForeignKey, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


class Policy(Base):
    __tablename__ = "policies"

    policy_no: Mapped[str] = mapped_column(String(20), primary_key=True)
    holder_first_name: Mapped[str] = mapped_column(String(80))
    city: Mapped[str] = mapped_column(String(80))
    make_model: Mapped[str] = mapped_column(String(120))
    reg_no: Mapped[str] = mapped_column(String(20), index=True)
    first_registration_date: Mapped[str] = mapped_column(String(10))
    idv_inr: Mapped[int] = mapped_column(Integer)
    start_date: Mapped[str] = mapped_column(String(10))
    end_date: Mapped[str] = mapped_column(String(10))
    zero_dep_addon: Mapped[bool] = mapped_column(Boolean)
    ncb_percent: Mapped[int] = mapped_column(Integer)
    base_od_premium_inr: Mapped[int] = mapped_column(Integer)

    claims: Mapped[list["Claim"]] = relationship(back_populates="policy")


class Garage(Base):
    __tablename__ = "garages"

    garage_id: Mapped[str] = mapped_column(String(10), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    city: Mapped[str] = mapped_column(String(80), index=True)
    network: Mapped[bool] = mapped_column(Boolean)

    claims: Mapped[list["Claim"]] = relationship(back_populates="garage")


class Claim(Base):
    __tablename__ = "claims"

    claim_id: Mapped[str] = mapped_column(String(20), primary_key=True)
    policy_no: Mapped[str] = mapped_column(ForeignKey("policies.policy_no"), index=True)
    garage_id: Mapped[str] = mapped_column(ForeignKey("garages.garage_id"))
    claim_type: Mapped[str] = mapped_column(String(20))  # accident | theft | flood | glass
    incident_date: Mapped[str] = mapped_column(String(10))
    reported_at: Mapped[str] = mapped_column(String(19))
    description: Mapped[str] = mapped_column(Text)
    driver_had_valid_licence: Mapped[bool] = mapped_column(Boolean)
    alcohol_involved: Mapped[bool] = mapped_column(Boolean)
    commercial_use: Mapped[bool] = mapped_column(Boolean)
    cause: Mapped[str] = mapped_column(String(40))
    documents_submitted: Mapped[str] = mapped_column(Text)  # JSON array of doc codes
    status: Mapped[str] = mapped_column(String(40), index=True)
    status_updated_at: Mapped[str] = mapped_column(String(19))
    reminders_sent: Mapped[int] = mapped_column(Integer, default=0)
    last_reminder_at: Mapped[str | None] = mapped_column(String(19), nullable=True)
    approved_amount_inr: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # L2 rules engine outputs (POST /api/claims triage). flags is a JSON array string.
    flags: Mapped[str] = mapped_column(Text, default="[]")
    triage_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    estimated_payable_inr: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[str] = mapped_column(String(19))

    policy: Mapped["Policy"] = relationship(back_populates="claims")
    garage: Mapped["Garage"] = relationship(back_populates="claims")
    estimate_items: Mapped[list["EstimateItem"]] = relationship(
        back_populates="claim", cascade="all, delete-orphan"
    )
    events: Mapped[list["ClaimEvent"]] = relationship(
        back_populates="claim", cascade="all, delete-orphan"
    )
    photos: Mapped[list["Photo"]] = relationship(
        back_populates="claim", cascade="all, delete-orphan"
    )
    notifications: Mapped[list["Notification"]] = relationship(
        back_populates="claim", cascade="all, delete-orphan"
    )


class EstimateItem(Base):
    __tablename__ = "estimate_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    claim_id: Mapped[str] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    item: Mapped[str] = mapped_column(String(120))
    part_type: Mapped[str] = mapped_column(String(20))  # plastic|rubber|fibreglass|glass|paint|labour|metal|total
    amount_inr: Mapped[int] = mapped_column(Integer)

    claim: Mapped["Claim"] = relationship(back_populates="estimate_items")


class ClaimEvent(Base):
    """One table = audit trail + internal notes (actor + event_type distinguish them)."""
    __tablename__ = "claim_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    claim_id: Mapped[str] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    event_type: Mapped[str] = mapped_column(String(30))  # CREATED|STATUS_CHANGED|NOTE_ADDED|PHOTO_UPLOADED
    actor: Mapped[str] = mapped_column(String(20))       # customer|ops|system
    from_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    to_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(String(19))

    claim: Mapped["Claim"] = relationship(back_populates="events")


class Photo(Base):
    __tablename__ = "photos"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    claim_id: Mapped[str] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(80))
    size_bytes: Mapped[int] = mapped_column(Integer)
    data: Mapped[bytes] = mapped_column(LargeBinary)  # raw image bytes
    uploaded_at: Mapped[str] = mapped_column(String(19))

    claim: Mapped["Claim"] = relationship(back_populates="photos")


class Notification(Base):
    """Outbox — templates only (ACK, DOCS_MISSING, ...). Nothing is really sent in Level 1."""
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    claim_id: Mapped[str] = mapped_column(ForeignKey("claims.claim_id"), index=True)
    template: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[str] = mapped_column(String(19))

    claim: Mapped["Claim"] = relationship(back_populates="notifications")
