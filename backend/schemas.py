"""Pydantic request/response schemas (M2).

Customer and ops serializers are deliberately separate functions:
`claim_detail_ops` includes the audit trail; the customer serializer never does.
"""
import json
from pydantic import BaseModel, Field


class PolicyVerifyRequest(BaseModel):
    policy_no: str = Field(min_length=1, max_length=20)
    reg_no: str = Field(min_length=1, max_length=20)


class DeclarationIn(BaseModel):
    driver_had_valid_licence: bool = True
    alcohol_involved: bool = False
    commercial_use: bool = False
    cause: str = Field(default="collision", max_length=40)


class EstimateItemIn(BaseModel):
    item: str = Field(min_length=1, max_length=120)
    part_type: str = Field(min_length=1, max_length=20)
    amount_inr: int = Field(ge=0)


class ClaimCreateIn(BaseModel):
    """Body of POST /api/claims — same shape as practice_claims.json entries.

    claim_id is optional: judges' checker supplies it, the customer app does not.
    declarations default to clean (licence=yes, no alcohol, private use) so a
    caller may omit them; the fields only matter for Level 2 triage.
    """
    claim_id: str | None = Field(None, min_length=3, max_length=20, pattern=r"^[A-Za-z0-9\-]+$")
    policy_no: str = Field(min_length=1, max_length=20)
    claim_type: str = Field(min_length=1, max_length=20)
    incident_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    reported_at: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$")
    garage_id: str = Field(min_length=1, max_length=10)
    description: str = Field(min_length=1, max_length=2000)
    declarations: DeclarationIn = DeclarationIn()
    documents_submitted: list[str] = Field(default_factory=list)
    estimate: list[EstimateItemIn] = Field(default_factory=list)


class PolicyCard(BaseModel):
    """What the customer sees after verifying their policy."""
    policy_no: str
    holder_first_name: str
    city: str
    make_model: str
    reg_no: str
    idv_inr: int
    start_date: str
    end_date: str
    zero_dep_addon: bool


class GarageOut(BaseModel):
    garage_id: str
    name: str
    city: str
    network: bool


class EstimateItemOut(BaseModel):
    item: str
    part_type: str
    amount_inr: int


class ClaimRow(BaseModel):
    """One row in the ops claims queue."""
    claim_id: str
    policy_no: str
    holder_first_name: str
    reg_no: str
    claim_type: str
    incident_date: str
    reported_at: str
    status: str
    documents_submitted: list[str]
    documents_required: list[str]
    missing_documents: list[str]
    garage_name: str
    garage_network: bool
    approved_amount_inr: int | None = None


class ClaimEventOut(BaseModel):
    id: int
    event_type: str
    actor: str
    from_status: str | None
    to_status: str | None
    note: str | None
    created_at: str


class ClaimPhotoMeta(BaseModel):
    id: int
    filename: str
    content_type: str
    size_bytes: int
    uploaded_at: str


class ClaimDetailCustomer(BaseModel):
    """Customer tracking view — NO internal notes, NO ops audit detail."""
    claim_id: str
    policy_no: str
    holder_first_name: str
    make_model: str
    reg_no: str
    claim_type: str
    incident_date: str
    reported_at: str
    status: str
    status_updated_at: str
    documents_submitted: list[str]
    documents_required: list[str]
    missing_documents: list[str]
    garage_name: str
    garage_city: str
    garage_network: bool
    estimate: list[EstimateItemOut]
    estimate_total_inr: int
    estimated_payable_inr: int  # raw total − 1000, floored at 0 ("before depreciation")
    approved_amount_inr: int | None
    photos: list[ClaimPhotoMeta]
    timeline: list[ClaimEventOut]  # customer-safe events only


class ClaimDetailOps(ClaimDetailCustomer):
    """Ops view — everything the customer view has, plus the full audit trail
    including internal ops notes."""
    vehicle_first_registration_date: str
    policy_start_date: str
    policy_end_date: str
    idv_inr: int
    zero_dep_addon: bool
    ncb_percent: int
    declarations: dict[str, object]
    audit_trail: list[ClaimEventOut]  # complete, including NOTE_ADDED by ops


class CustomerSafeEventOut(ClaimEventOut):
    """Event as the customer sees it."""
    pass


class ClaimStatusUpdateIn(BaseModel):
    """Body of PATCH /api/claims/{id}/status (M4).

    `status` is validated against the official vocabulary in the endpoint
    (so the 422 message lists the allowed values). `note` is an optional
    remark attached to the STATUS_CHANGED audit event. `approved_amount_inr`
    is optional — ops sets it when approving/rejecting.
    """
    status: str = Field(min_length=1, max_length=40)
    note: str | None = Field(None, max_length=2000)
    approved_amount_inr: int | None = Field(None, ge=0)


class NoteCreateIn(BaseModel):
    """Body of POST /api/claims/{id}/notes — an internal ops note."""
    note: str = Field(min_length=1, max_length=2000)
