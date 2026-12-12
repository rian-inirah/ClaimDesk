import { useEffect, useRef, useState } from "react";
import { verifyPolicy, getGarages, createClaim, uploadPhoto } from "../api/client";
import { requiredDocs, DOC_INFO } from "../lib/docs";
import { inr, humanDate, todayISO, nowISO } from "../lib/format";
import { CLAIM_TYPE_LABELS } from "../lib/status";
import Stepper from "../components/Stepper";
import Card from "../components/Card";
import Field from "../components/Field";
import Button from "../components/Button";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import { useVerifiedPolicy } from "../components/PolicyContext";
import {
  AccidentIcon,
  TheftIcon,
  FloodIcon,
  GlassIcon,
  CardIcon,
  CashIcon,
  CheckCircleIcon,
  WarnIcon,
  DocIcon,
  CameraIcon,
  WrenchIcon,
  XIcon,
  ArrowRightIcon,
} from "../components/Icons";
import SuccessScreen from "./SuccessScreen";

const STEPS = ["Verify", "Incident", "Garage", "Documents", "Estimate", "Photos", "Review"];
const DRAFT_KEY = "claimdesk:file-draft";

const PART_TYPES = ["plastic", "metal", "glass", "paint", "labour", "rubber", "fibreglass"];
const MAX_PHOTO_MB = 5;
const MAX_PHOTO_BYTES = MAX_PHOTO_MB * 1024 * 1024;

const EMPTY_FORM = {
  policyNo: "",
  regNo: "",
  policy: null,
  claimType: "",
  incidentDate: "",
  description: "",
  hadLicence: true,
  alcohol: false,
  commercial: false,
  cause: "collision",
  garageId: "",
  garage: null,
  docsSubmitted: [],
  estimate: [],
  photos: [], // { file, url, progress } — client-held until submit
};

function loadDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.form) return null;
    return {
      step: Math.min(Math.max(1, parsed.step || 1), STEPS.length),
      maxVisited: Math.min(Math.max(1, parsed.maxVisited || parsed.step || 1), STEPS.length),
      form: { ...EMPTY_FORM, ...parsed.form, photos: [] },
    };
  } catch {
    return null;
  }
}

function saveDraft(step, maxVisited, form) {
  try {
    sessionStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ step, maxVisited, form: { ...form, photos: [] } }),
    );
  } catch {
    // storage unavailable — the journey still works, just without resume
  }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

function focusFirstError() {
  requestAnimationFrame(() => {
    const el = document.querySelector("#main-content .field-error, #main-content .error-summary");
    if (el) {
      el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: false });
    }
  });
}

export default function FileClaim() {
  const [draftInit] = useState(loadDraft);
  const [step, setStep] = useState(draftInit?.step ?? 1);
  const [maxVisited, setMaxVisited] = useState(draftInit?.maxVisited ?? 1);
  const [form, setForm] = useState(draftInit?.form ?? EMPTY_FORM);
  const [restored, setRestored] = useState(Boolean(draftInit));
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const { setVerified } = useVerifiedPolicy();

  const set = (patch) =>
    setForm((f) => (typeof patch === "function" ? { ...f, ...patch(f) } : { ...f, ...patch }));

  // Persist wizard progress so a refresh mid-journey doesn't lose anything.
  useEffect(() => {
    if (result) return;
    saveDraft(step, maxVisited, form);
  }, [step, maxVisited, form, result]);

  function goStep(n) {
    setStep(n);
    setMaxVisited((m) => Math.max(m, n));
    window.scrollTo(0, 0);
  }

  function dismissDraft() {
    clearDraft();
    setRestored(false);
  }

  async function submit() {
    setSubmitting(true);
    setSubmitError("");
    try {
      const payload = {
        policy_no: form.policyNo.trim().toUpperCase(),
        claim_type: form.claimType,
        incident_date: form.incidentDate,
        reported_at: nowISO(),
        garage_id: form.garageId,
        description: form.description.trim(),
        declarations: {
          driver_had_valid_licence: form.hadLicence,
          alcohol_involved: form.alcohol,
          commercial_use: form.commercial,
          cause: (form.cause || "collision").trim().slice(0, 40) || "collision",
        },
        documents_submitted: form.docsSubmitted,
        estimate: form.estimate
          .filter((r) => r.item.trim() && r.amount !== "")
          .map((r) => ({ item: r.item.trim(), part_type: r.partType, amount_inr: Math.max(0, Math.round(Number(r.amount))) })),
      };
      const created = await createClaim(payload);
      // Photos upload to POST /api/claims/{id}/photos after claim creation;
      // a failed upload never blocks the claim.
      for (const p of form.photos) {
        try {
          await uploadPhoto(created.claim_id, p.file);
        } catch {
          // photos are optional — never block the claim on them
        }
      }
      clearDraft();
      setResult(created);
      window.scrollTo(0, 0);
    } catch (e) {
      setSubmitError(e.message);
      window.scrollTo(0, 0);
      focusFirstError();
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <SuccessScreen
        result={result}
        estimateTotal={form.estimate.reduce(
          (s, r) => s + (r.item.trim() && r.amount !== "" ? Math.max(0, Math.round(Number(r.amount) || 0)) : 0),
          0,
        )}
      />
    );
  }

  return (
    <div>
      <Stepper steps={STEPS} step={step} maxVisited={maxVisited} onGo={goStep} />

      {restored ? (
        <div className="restore-note" role="status">
          <span>
            We restored your draft — you can pick up where you left off. Nothing was submitted yet.
          </span>
          <button type="button" className="restore-dismiss" onClick={dismissDraft} aria-label="Discard restored draft and start over">
            <XIcon size={13} />
          </button>
        </div>
      ) : null}

      {submitError ? (
        <div className="error-banner error-summary" role="alert" tabIndex={-1}>
          <WarnIcon size={16} className="banner-icon" />
          <span>{submitError}</span>
        </div>
      ) : null}

      {step === 1 && <VerifyStep form={form} set={set} setVerified={setVerified} onNext={() => goStep(2)} />}
      {step === 2 && <IncidentStep form={form} set={set} onNext={() => goStep(3)} onBack={() => goStep(1)} />}
      {step === 3 && <GarageStep form={form} set={set} onNext={() => goStep(4)} onBack={() => goStep(2)} />}
      {step === 4 && <DocsStep form={form} set={set} onNext={() => goStep(5)} onBack={() => goStep(3)} />}
      {step === 5 && <EstimateStep form={form} set={set} onNext={() => goStep(6)} onBack={() => goStep(4)} />}
      {step === 6 && <PhotosStep form={form} set={set} onNext={() => goStep(7)} onBack={() => goStep(5)} />}
      {step === 7 && (
        <ReviewStep
          form={form}
          goTo={goStep}
          submitting={submitting}
          onBack={() => goStep(6)}
          onSubmit={submit}
        />
      )}
    </div>
  );
}

function WizardNav({ onBack, onNext, nextLabel = "Continue", nextDisabled }) {
  return (
    <div className="wizard-nav">
      {onBack ? (
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
      ) : null}
      <Button variant="primary" onClick={onNext} disabled={nextDisabled}>
        {nextLabel}
        <ArrowRightIcon size={16} />
      </Button>
    </div>
  );
}

// ---- Step 1: Verify ----

function VerifyStep({ form, set, setVerified, onNext }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleVerify() {
    setBusy(true);
    setError("");
    try {
      const policy = await verifyPolicy(form.policyNo, form.regNo);
      set({ policy });
      setVerified(policy);
    } catch (e) {
      set({ policy: null });
      setVerified(null);
      setError(e.message);
      focusFirstError();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="verify-layout">
      <Card title="Let's find your policy">
        <p className="field-hint step-lead">
          Enter the details exactly as they appear on your policy document — we'll pull up your cover right away.
        </p>
        <Field label="Policy number" hint="It starts with MP- and is on your policy document." error={error}>
          <input
            type="text"
            value={form.policyNo}
            onChange={(e) => set({ policyNo: e.target.value.toUpperCase(), policy: null })}
            placeholder="MP-1001"
            autoComplete="off"
            autoCapitalize="characters"
            className="mono"
          />
        </Field>
        <Field label="Vehicle registration number">
          <input
            type="text"
            value={form.regNo}
            onChange={(e) => set({ regNo: e.target.value.toUpperCase(), policy: null })}
            placeholder="KA-01-AB-1234"
            autoComplete="off"
            autoCapitalize="characters"
            className="mono"
          />
        </Field>
        <Button variant="primary" block onClick={handleVerify} disabled={busy || !form.policyNo.trim() || !form.regNo.trim()}>
          {busy ? "Checking…" : form.policy ? "Verified ✓" : "Verify my policy"}
        </Button>
        {form.policy ? <WizardNav onNext={onNext} nextLabel="Continue" /> : null}
      </Card>

      <div className="verify-preview">
        {form.policy ? (
          <VehicleCard policy={form.policy} />
        ) : (
          <VehicleCardPlaceholder busy={busy} />
        )}
      </div>
    </div>
  );
}

function CarSilhouette() {
  return (
    <svg viewBox="0 0 200 84" className="car-silhouette" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M28 58 40 32c2-4.5 6-7.5 11-7.5h58c5 0 9.5 2.5 12 6.5l11 17 24 5c4.5 1 8 5 8 9.5V68a4 4 0 0 1-4 4h-10" />
        <path d="M42 72h96" />
        <path d="M60 24.5V56m0 0H28" />
        <path d="M76 24.5 78 56m24-31.5 6 31.5" />
      </g>
      <g fill="currentColor">
        <circle cx="56" cy="72" r="9" opacity="0.25" />
        <circle cx="124" cy="72" r="9" opacity="0.25" />
      </g>
    </svg>
  );
}

function VehicleCard({ policy }) {
  return (
    <div className="card vehicle-card vehicle-card-live">
      <div className="vehicle-card-head">
        <span className="vehicle-verified-badge">
          <CheckCircleIcon size={15} />
          Verified
        </span>
        <CarSilhouette />
      </div>
      <h2 className="card-title">This is your cover</h2>
      <table className="fact-list">
        <tbody>
          <tr><th scope="row">Policyholder</th><td>{policy.holder_first_name}</td></tr>
          <tr><th scope="row">Vehicle</th><td>{policy.make_model}</td></tr>
          <tr><th scope="row">Registration</th><td className="mono">{policy.reg_no}</td></tr>
          <tr><th scope="row">Insured value</th><td>{inr(policy.idv_inr)}</td></tr>
          <tr><th scope="row">Cover from</th><td>{humanDate(policy.start_date)} to {humanDate(policy.end_date)}</td></tr>
          {policy.city ? (
            <tr><th scope="row">City</th><td>{policy.city}</td></tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

function VehicleCardPlaceholder({ busy }) {
  return (
    <div className="card vehicle-card vehicle-card-empty" aria-hidden="true">
      <div className="vehicle-card-head">
        <span className="vehicle-verified-badge vehicle-verified-idle">
          {busy ? "Checking…" : "Your vehicle appears here"}
        </span>
        <CarSilhouette />
      </div>
      <p className="vehicle-empty-hint">
        We'll show your vehicle, insured value and cover dates here once we've verified your policy.
      </p>
    </div>
  );
}

// ---- Step 2: Incident ----

const CLAIM_TYPE_OPTIONS = [
  { value: "accident", label: "Accident", sub: "A bump, collision or damage while driving or parked", Icon: AccidentIcon },
  { value: "theft", label: "Theft", sub: "Your vehicle or parts of it were stolen", Icon: TheftIcon },
  { value: "flood", label: "Flood", sub: "Water damage from flooding or heavy rain", Icon: FloodIcon },
  { value: "glass", label: "Glass damage", sub: "Cracked or shattered windscreen or windows", Icon: GlassIcon },
];

function IncidentStep({ form, set, onNext, onBack }) {
  const [errors, setErrors] = useState({});
  const today = todayISO();

  function validate() {
    const e = {};
    if (!form.claimType) e.claimType = "Please choose what happened.";
    if (!form.incidentDate) e.incidentDate = "Please tell us the date it happened.";
    else if (form.incidentDate > today) e.incidentDate = "The date can't be in the future.";
    else if (form.policy && form.incidentDate < form.policy.start_date)
      e.incidentDate = `The date can't be before your cover started (${humanDate(form.policy.start_date)}).`;
    if (form.description.trim().length < 20)
      e.description = "Please describe what happened in at least 20 characters — it helps us review faster.";
    setErrors(e);
    if (Object.keys(e).length) focusFirstError();
    return Object.keys(e).length === 0;
  }

  return (
    <div>
      <Card title="What happened?">
        <fieldset className="claimtype-fieldset">
          <legend className="field-label">Type of claim</legend>
          <div className="claimtype-grid" role="radiogroup" aria-label="Type of claim">
            {CLAIM_TYPE_OPTIONS.map(({ value, label, sub, Icon }) => (
              <div
                key={value}
                role="radio"
                tabIndex={0}
                aria-checked={form.claimType === value}
                className={`claimtype-card${form.claimType === value ? " is-selected" : ""}`}
                onClick={() => set({ claimType: value })}
                onKeyDown={(ev) => {
                  if (ev.key === " " || ev.key === "Enter") {
                    ev.preventDefault();
                    set({ claimType: value });
                  }
                }}
              >
                <span className="claimtype-icon" aria-hidden="true">
                  <Icon size={22} />
                </span>
                <span className="select-title">{label}</span>
                <span className="select-sub">{sub}</span>
              </div>
            ))}
          </div>
          {errors.claimType ? (
            <p className="field-error" role="alert"><WarnIcon size={14} /> {errors.claimType}</p>
          ) : null}
        </fieldset>

        <Field label="Date it happened" error={errors.incidentDate}>
          <input
            type="date"
            max={today}
            min={form.policy ? form.policy.start_date : undefined}
            value={form.incidentDate}
            onChange={(e) => set({ incidentDate: e.target.value })}
          />
        </Field>

        <Field label="Tell us what happened" error={errors.description}>
          <textarea
            value={form.description}
            maxLength={2000}
            placeholder="A short description — where you were, what was damaged, anything else we should know."
            onChange={(e) => set({ description: e.target.value })}
          />
        </Field>
        <p className={`char-counter${form.description.trim().length > 0 && form.description.trim().length < 20 ? " char-counter-warn" : ""}`}>
          {form.description.trim().length} characters (minimum 20)
        </p>
      </Card>

      <Card title="A few quick declarations">
        <p className="field-hint step-lead">
          These are standard questions for every claim — answering honestly keeps your cover intact.
        </p>
        <YesNo
          question="Did the driver have a valid driving licence?"
          value={form.hadLicence}
          onChange={(v) => set({ hadLicence: v })}
        />
        <YesNo
          question="Was alcohol involved?"
          value={form.alcohol}
          onChange={(v) => set({ alcohol: v })}
        />
        <YesNo
          question="Is the vehicle used for commercial purposes (like deliveries or taxis)?"
          value={form.commercial}
          onChange={(v) => set({ commercial: v })}
        />
        <Field label="Main cause (optional)" hint="A short phrase, up to 40 characters.">
          <input
            type="text"
            maxLength={40}
            value={form.cause}
            onChange={(e) => set({ cause: e.target.value })}
            placeholder="collision"
          />
        </Field>
      </Card>

      <WizardNav onBack={onBack} onNext={() => validate() && onNext()} />
    </div>
  );
}

function YesNo({ question, value, onChange }) {
  return (
    <div className="field">
      <span className="field-label">{question}</span>
      <div className="yesno" role="group" aria-label={question}>
        <button type="button" aria-pressed={value === true} onClick={() => onChange(true)}>
          Yes
        </button>
        <button type="button" aria-pressed={value === false} onClick={() => onChange(false)}>
          No
        </button>
      </div>
    </div>
  );
}

// ---- Step 3: Garage ----

function GarageStep({ form, set, onNext, onBack }) {
  const [garages, setGarages] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    getGarages()
      .then((data) => {
        if (!cancelled) setGarages(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const city = form.policy?.city;
  const sorted = garages
    ? [...garages].sort((a, b) => {
        if (city && a.city === city && b.city !== city) return -1;
        if (city && b.city === city && a.city !== city) return 1;
        return a.city.localeCompare(b.city) || a.name.localeCompare(b.name);
      })
    : [];

  // Group by city, policy city first.
  const groups = [];
  for (const g of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.city === g.city) last.items.push(g);
    else groups.push({ city: g.city, items: [g] });
  }

  function chooseGarage(g) {
    set({ garageId: g.garage_id, garage: g });
  }

  return (
    <div>
      <Card title="Where would you like the vehicle repaired?">
        <p className="field-hint step-lead">
          At a cashless garage, we settle the bill directly. Anywhere else, you pay and we reimburse you.
        </p>
        {loading ? (
          <Loading label="Finding garages near you…" />
        ) : error ? (
          <div>
            <div className="error-banner" role="alert">
              <WarnIcon size={16} className="banner-icon" />
              <span>{error}</span>
            </div>
            <Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>Try again</Button>
          </div>
        ) : sorted.length === 0 ? (
          <EmptyState title="No garages are listed right now.">
            Please try again in a moment — or continue and we'll help you find one.
          </EmptyState>
        ) : (
          <div role="radiogroup" aria-label="Choose a garage">
            {groups.map((group) => (
              <div key={group.city} className="garage-city-group">
                <h3 className="garage-city-header">
                  {group.city}
                  {city === group.city ? <span className="tag tag-your-city">Your city</span> : null}
                </h3>
                <div className="select-list">
                  {group.items.map((g) => {
                    const selected = form.garageId === g.garage_id;
                    return (
                      <div
                        key={g.garage_id}
                        role="radio"
                        tabIndex={0}
                        aria-checked={selected}
                        className={`select-card garage-card${selected ? " is-selected" : ""}`}
                        onClick={() => chooseGarage(g)}
                        onKeyDown={(ev) => {
                          if (ev.key === " " || ev.key === "Enter") {
                            ev.preventDefault();
                            chooseGarage(g);
                          }
                        }}
                      >
                        <span className="garage-card-body">
                          <span className="select-title">{g.name}</span>
                          <span className="select-sub">{g.city}</span>
                        </span>
                        {g.network ? (
                          <span className="badge badge-cashless">
                            <CardIcon size={13} /> Cashless
                          </span>
                        ) : (
                          <span className="badge badge-reimburse">
                            <CashIcon size={13} /> Pay &amp; reimburse
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        {form.garage && !form.garage.network ? (
          <p className="field-hint garage-hint">
            You've picked a non-network garage — you'll pay the repair bill yourself and we'll reimburse you after
            review.
          </p>
        ) : null}
      </Card>
      <WizardNav onBack={onBack} onNext={onNext} nextDisabled={!form.garageId} />
    </div>
  );
}

// ---- Step 4: Documents ----

function DocsStep({ form, set, onNext, onBack }) {
  const required = requiredDocs(form.claimType);
  const missing = required.filter((d) => !form.docsSubmitted.includes(d));

  function toggle(code) {
    set({
      docsSubmitted: form.docsSubmitted.includes(code)
        ? form.docsSubmitted.filter((d) => d !== code)
        : [...form.docsSubmitted, code],
    });
  }

  return (
    <div>
      <Card title={`Documents for a ${CLAIM_TYPE_LABELS[form.claimType]?.toLowerCase()} claim`}>
        <p className="field-hint step-lead">
          Tick what you have ready. You can still file the claim without everything — we'll just ask for the rest.
        </p>
        {required.map((code) => {
          const ready = form.docsSubmitted.includes(code);
          return (
            <div className={`check-item${ready ? " check-item-ready" : ""}`} key={code}>
              <input
                type="checkbox"
                id={`doc-${code}`}
                checked={ready}
                onChange={() => toggle(code)}
              />
              <label htmlFor={`doc-${code}`}>
                <span className="check-name">
                  {DOC_INFO[code]?.label || code}
                  <span className={`doc-state ${ready ? "doc-state-ready" : "doc-state-needed"}`}>
                    {ready ? (
                      <>
                        <CheckCircleIcon size={12} /> Ready
                      </>
                    ) : (
                      <>
                        <DocIcon size={12} /> Needed
                      </>
                    )}
                  </span>
                </span>
                <span className="check-desc">{DOC_INFO[code]?.desc || ""}</span>
              </label>
            </div>
          );
        })}
        <div className={`docs-summary ${missing.length ? "docs-summary-warn" : "docs-summary-ok"}`}>
          {missing.length ? (
            <>
              <WarnIcon size={15} className="banner-icon" />
              <span>
                Still needed: {missing.map((d) => DOC_INFO[d]?.label || d).join(", ")}
              </span>
            </>
          ) : (
            <>
              <CheckCircleIcon size={15} className="banner-icon" />
              <span>All required documents are ready — you're all set.</span>
            </>
          )}
        </div>
      </Card>
      <WizardNav onBack={onBack} onNext={onNext} nextLabel="Continue" />
    </div>
  );
}

// ---- Step 5: Estimate ----

function EstimateStep({ form, set, onNext, onBack }) {
  const rows = form.estimate;
  const total = rows.reduce((s, r) => s + (r.item.trim() && r.amount !== "" ? Math.max(0, Math.round(Number(r.amount) || 0)) : 0), 0);

  function addRow() {
    set({ estimate: [...rows, { item: "", partType: "plastic", amount: "" }] });
  }
  function updateRow(i, patch) {
    set({ estimate: rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) });
  }
  function removeRow(i) {
    set({ estimate: rows.filter((_, idx) => idx !== i) });
  }

  return (
    <div>
      <Card title="Repair estimate (optional)">
        <p className="field-hint step-lead">
          If the garage gave you a written estimate, add the main lines here — it helps us review faster.
        </p>

        {rows.length === 0 ? (
          <EmptyState title="No estimate lines added yet.">
            You can skip this — or add the first line below.
          </EmptyState>
        ) : (
          rows.map((row, i) => (
            <div className="estimate-row" key={i}>
              <Field label="What needs repair or replacement">
                <input
                  type="text"
                  value={row.item}
                  maxLength={120}
                  placeholder="e.g. Front bumper"
                  onChange={(e) => updateRow(i, { item: e.target.value })}
                />
              </Field>
              <div className="estimate-row-controls">
                <div className="field estimate-field-type">
                  <label className="field-label" htmlFor={`pt-${i}`}>Type</label>
                  <select id={`pt-${i}`} value={row.partType} onChange={(e) => updateRow(i, { partType: e.target.value })}>
                    {PART_TYPES.map((pt) => (
                      <option key={pt} value={pt}>{pt}</option>
                    ))}
                  </select>
                </div>
                <div className="field estimate-field-amount">
                  <label className="field-label" htmlFor={`amt-${i}`}>Amount (₹)</label>
                  <input
                    id={`amt-${i}`}
                    type="number"
                    min={0}
                    value={row.amount}
                    placeholder="0"
                    onChange={(e) => updateRow(i, { amount: e.target.value })}
                  />
                </div>
                <Button variant="secondary" onClick={() => removeRow(i)} aria-label={`Remove line ${row.item || i + 1}`}>
                  Remove
                </Button>
              </div>
            </div>
          ))
        )}

        <Button variant="secondary" onClick={addRow}>
          <WrenchIcon size={15} /> Add a line
        </Button>

        {total > 0 ? (
          <div className="estimate-total-card" aria-live="polite">
            <table className="estimate-table">
              <tfoot>
                <tr>
                  <td>Estimated total (before deductions)</td>
                  <td className="num">{inr(total)}</td>
                </tr>
              </tfoot>
            </table>
            <p className="payable-note">This is your own estimate — the final payable amount is confirmed after review.</p>
          </div>
        ) : null}
      </Card>
      <WizardNav
        onBack={onBack}
        onNext={onNext}
        nextLabel={total > 0 ? "Continue" : "Skip — I don't have an estimate yet"}
      />
    </div>
  );
}

// ---- Step 6: Photos ----

function PhotosStep({ form, set, onNext, onBack }) {
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  function addFiles(files) {
    setError("");
    const accepted = [];
    const rejected = [];
    for (const f of files) {
      if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) {
        rejected.push(`"${f.name}" isn't a PNG, JPEG or WebP image. Please pick a photo in one of those formats.`);
        continue;
      }
      if (f.size > MAX_PHOTO_BYTES) {
        rejected.push(`"${f.name}" is larger than ${MAX_PHOTO_MB} MB. Please choose a smaller photo.`);
        continue;
      }
      accepted.push(f);
    }
    if (rejected.length) setError(rejected.join(" "));
    if (accepted.length) {
      // Honest local progress: read each file on-device (no upload yet),
      // show a short processing state, then keep it client-held until submit.
      const entries = accepted.map((f) => ({ file: f, url: URL.createObjectURL(f), progress: 0 }));
      set({ photos: [...form.photos, ...entries] });
      entries.forEach((entry) => {
        const reader = new FileReader();
        reader.onload = () => {
          set((f) => ({
            photos: f.photos.map((p) =>
              p.file === entry.file ? { ...p, progress: 100 } : p,
            ),
          }));
        };
        reader.onprogress = (ev) => {
          if (ev.lengthComputable) {
            const pct = Math.round((ev.loaded / ev.total) * 90);
            set((f) => ({
              photos: f.photos.map((p) =>
                p.file === entry.file ? { ...p, progress: Math.min(90, pct) } : p,
              ),
            }));
          }
        };
        reader.readAsDataURL(entry.file);
      });
    }
  }

  function handleFiles(e) {
    addFiles(Array.from(e.target.files || []));
    e.target.value = "";
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    addFiles(Array.from(e.dataTransfer?.files || []));
  }

  function remove(i) {
    set({ photos: form.photos.filter((_, idx) => idx !== i) });
  }

  const pending = form.photos.filter((p) => p.progress < 100).length;

  return (
    <div>
      <Card title="Photos of the damage (optional)">
        <p className="field-hint step-lead">
          Clear photos of the damage help us settle faster. PNG, JPEG or WebP, up to {MAX_PHOTO_MB} MB each.
          Photos stay on your device until you submit the claim.
        </p>

        {form.photos.length > 0 ? (
          <div className="photo-grid">
            {form.photos.map((p, i) => (
              <div className="photo-item" key={p.url}>
                <img className="photo-thumb" src={p.url} alt={`Damage photo ${i + 1}`} />
                {p.progress < 100 ? (
                  <div className="photo-progress" aria-label="Processing photo">
                    <span className="photo-progress-bar" style={{ width: `${p.progress}%` }} />
                  </div>
                ) : null}
                <button type="button" className="photo-remove" onClick={() => remove(i)} aria-label={`Remove photo ${i + 1}`}>
                  <XIcon size={12} />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <div
          className={`dropzone${dragOver ? " dropzone-active" : ""}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          aria-label="Add damage photos — click or drag and drop"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
        >
          <CameraIcon size={24} className="dropzone-icon" />
          <span className="dropzone-title">
            {form.photos.length ? "Add more photos" : "Drag & drop photos here"}
          </span>
          <span className="dropzone-sub">
            {form.photos.length ? "or click to browse" : "or click to browse your files"}
          </span>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            onChange={handleFiles}
            style={{ display: "none" }}
          />
        </div>
        {pending > 0 ? (
          <p className="field-hint">Processing {pending} photo{pending > 1 ? "s" : ""} on your device…</p>
        ) : null}
        {error ? (
          <p className="field-error" role="alert">
            <WarnIcon size={14} /> {error}
          </p>
        ) : null}
      </Card>
      <WizardNav onBack={onBack} onNext={onNext} nextLabel="Continue" />
    </div>
  );
}

// ---- Step 7: Review ----

function ReviewStep({ form, goTo, submitting, onBack, onSubmit }) {
  const required = requiredDocs(form.claimType);
  const missingDocs = required.filter((d) => !form.docsSubmitted.includes(d));
  const estimateTotal = form.estimate.reduce(
    (s, r) => s + (r.item.trim() && r.amount !== "" ? Math.max(0, Math.round(Number(r.amount) || 0)) : 0),
    0,
  );

  return (
    <div>
      <Card title="Check everything before you submit">
        <ReviewSection title="Policy" onEdit={() => goTo(1)}>
          <span className="mono">{form.policyNo}</span> · <span className="mono">{form.policy?.reg_no}</span> ·{" "}
          {form.policy?.make_model}
        </ReviewSection>
        <ReviewSection title="Incident" onEdit={() => goTo(2)}>
          {CLAIM_TYPE_LABELS[form.claimType]} on {humanDate(form.incidentDate)} — {form.description.trim()}
        </ReviewSection>
        <ReviewSection title="Garage" onEdit={() => goTo(3)}>
          {form.garage ? (
            <>
              {form.garage.name}, {form.garage.city}{" "}
              {form.garage.network ? (
                <span className="badge badge-cashless"><CardIcon size={12} /> Cashless</span>
              ) : (
                <span className="badge badge-reimburse"><CashIcon size={12} /> Pay &amp; reimburse</span>
              )}
            </>
          ) : (
            form.garageId
          )}
        </ReviewSection>
        <ReviewSection title="Documents" onEdit={() => goTo(4)}>
          {form.docsSubmitted.length
            ? form.docsSubmitted.map((d) => DOC_INFO[d]?.label || d).join(", ")
            : "None ticked yet"}
          {missingDocs.length ? ` · Still needed: ${missingDocs.map(docLabelOf).join(", ")}` : ""}
        </ReviewSection>
        <ReviewSection title="Estimate" onEdit={() => goTo(5)}>
          {estimateTotal > 0 ? `${inr(estimateTotal)} total` : "Not provided"}
        </ReviewSection>
        <ReviewSection title="Photos" onEdit={() => goTo(6)}>
          {form.photos.length ? `${form.photos.length} photo${form.photos.length > 1 ? "s" : ""} attached` : "None attached"}
        </ReviewSection>
      </Card>

      {missingDocs.length ? (
        <div className="warn-banner">
          <span className="warn-title">
            <WarnIcon size={16} className="banner-icon" /> You can still submit now
          </span>
          We'll mark your claim as "documents needed" for: {missingDocs.map(docLabelOf).join(", ")}.
        </div>
      ) : null}

      {form.docsSubmitted.includes("REPAIR_ESTIMATE") && estimateTotal === 0 ? (
        <div className="warn-banner">
          <span className="warn-title">
            <WarnIcon size={16} className="banner-icon" /> Check your repair estimate
          </span>
          You marked a repair estimate as submitted but added no estimate lines. If you have the garage's written
          estimate, go back and add the main items — it helps us review faster. If you don't have an estimate yet,
          untick "Repair estimate" in the documents step so we ask for it at the right time.
        </div>
      ) : null}

      <WizardNav onBack={onBack} onNext={onSubmit} nextLabel={submitting ? "Submitting…" : "Submit claim"} nextDisabled={submitting} />
    </div>
  );
}

function docLabelOf(code) {
  return DOC_INFO[code]?.label || code;
}

function ReviewSection({ title, onEdit, children }) {
  return (
    <div className="review-section">
      <h3>
        {title}
        <button type="button" className="btn-link review-edit" onClick={onEdit}>
          Edit
        </button>
      </h3>
      <p className="review-body">{children}</p>
    </div>
  );
}
