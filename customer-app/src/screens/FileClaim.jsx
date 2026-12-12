import { useEffect, useState } from "react";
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
import SuccessScreen from "./SuccessScreen";
const STEPS = ["Verify", "Incident", "Garage", "Documents", "Estimate", "Photos", "Review"];
const TOTAL_STEPS = STEPS.length;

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
  docsSubmitted: [],
  estimate: [],
  photos: [], // { file, url }
};

export default function FileClaim() {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setStepSafe = (n) => {
    setStep(n);
    window.scrollTo(0, 0);
  };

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
      // Photos are uploaded after creation (M5 endpoint is mocked client-side).
      for (const p of form.photos) {
        try {
          await uploadPhoto(created.claim_id, p.file);
        } catch {
          // photos are optional — never block the claim on them
        }
      }
      setResult(created);
      window.scrollTo(0, 0);
    } catch (e) {
      setSubmitError(e.message);
      window.scrollTo(0, 0);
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
      <Stepper stepLabel={STEPS[step - 1]} step={step} total={TOTAL_STEPS} />
      {submitError ? (
        <div className="error-banner" role="alert">
          <span aria-hidden="true">⚠ </span>
          {submitError}
        </div>
      ) : null}

      {step === 1 && <VerifyStep form={form} set={set} onNext={() => setStepSafe(2)} />}
      {step === 2 && <IncidentStep form={form} set={set} onNext={() => setStepSafe(3)} onBack={() => setStepSafe(1)} />}
      {step === 3 && <GarageStep form={form} set={set} onNext={() => setStepSafe(4)} onBack={() => setStepSafe(2)} />}
      {step === 4 && <DocsStep form={form} set={set} onNext={() => setStepSafe(5)} onBack={() => setStepSafe(3)} />}
      {step === 5 && <EstimateStep form={form} set={set} onNext={() => setStepSafe(6)} onBack={() => setStepSafe(4)} />}
      {step === 6 && <PhotosStep form={form} set={set} onNext={() => setStepSafe(7)} onBack={() => setStepSafe(5)} />}
      {step === 7 && (
        <ReviewStep
          form={form}
          goTo={setStepSafe}
          submitting={submitting}
          onBack={() => setStepSafe(6)}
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
      </Button>
    </div>
  );
}

// ---- Step 1: Verify ----

function VerifyStep({ form, set, onNext }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleVerify() {
    setBusy(true);
    setError("");
    try {
      const policy = await verifyPolicy(form.policyNo, form.regNo);
      set({ policy });
    } catch (e) {
      set({ policy: null });
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (    <div>
      <Card title="Let's find your policy">
        <p className="field-hint" style={{ marginTop: 0 }}>
          Enter the details exactly as they appear on your policy document.
        </p>
        <Field label="Policy number" hint="It starts with MP- and is on your policy document.">
          <input
            type="text"
            value={form.policyNo}
            onChange={(e) => set({ policyNo: e.target.value.toUpperCase(), policy: null })}
            placeholder="MP-1001"
            autoComplete="off"
            autoCapitalize="characters"
          />
        </Field>
        <Field label="Vehicle registration number" error={error}>
          <input
            type="text"
            value={form.regNo}
            onChange={(e) => set({ regNo: e.target.value.toUpperCase(), policy: null })}
            placeholder="KA-01-AB-1234"
            autoComplete="off"
            autoCapitalize="characters"
          />
        </Field>
        <Button variant="primary" block onClick={handleVerify} disabled={busy || !form.policyNo.trim() || !form.regNo.trim()}>
          {busy ? "Checking…" : form.policy ? "Verified ✓" : "Verify my policy"}
        </Button>
      </Card>

      {form.policy ? (
        <>
          <VehicleCard policy={form.policy} />
          <WizardNav onNext={onNext} nextLabel="Continue" />
        </>
      ) : null}
    </div>
  );
}

export function VehicleCard({ policy }) {
  return (
    <div className="card vehicle-card">
      <h2 className="card-title">Verified — this is your cover</h2>
      <table className="fact-list">
        <tbody>
          <tr><th scope="row">Policyholder</th><td>{policy.holder_first_name}</td></tr>
          <tr><th scope="row">Vehicle</th><td>{policy.make_model}</td></tr>
          <tr><th scope="row">Registration</th><td className="mono">{policy.reg_no}</td></tr>
          <tr><th scope="row">Insured value</th><td>{inr(policy.idv_inr)}</td></tr>
          <tr><th scope="row">Cover from</th><td>{humanDate(policy.start_date)} to {humanDate(policy.end_date)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

// ---- Step 2: Incident ----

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
    return Object.keys(e).length === 0;
  }

  const claimTypes = [
    { value: "accident", label: "Accident", sub: "A bump, collision or damage while driving or parked" },
    { value: "theft", label: "Theft", sub: "Your vehicle or parts of it were stolen" },
    { value: "flood", label: "Flood", sub: "Water damage from flooding or heavy rain" },
    { value: "glass", label: "Glass damage", sub: "Cracked or shattered windscreen or windows" },
  ];

  return (
    <div>
      <Card title="What happened?">
        <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
          <legend className="field-label" style={{ padding: 0 }}>
            Type of claim
          </legend>
          <div className="select-list" role="radiogroup" aria-label="Type of claim">
            {claimTypes.map((t) => (
              <div
                key={t.value}
                role="radio"
                tabIndex={0}
                aria-checked={form.claimType === t.value}
                className="select-card"
                onClick={() => set({ claimType: t.value })}
                onKeyDown={(ev) => {
                  if (ev.key === " " || ev.key === "Enter") {
                    ev.preventDefault();
                    set({ claimType: t.value });
                  }
                }}
              >
                <span className="select-title">{t.label}</span>
                <span className="select-sub">{t.sub}</span>
              </div>
            ))}
          </div>
          {errors.claimType ? (
            <p className="field-error" role="alert"><span aria-hidden="true">⚠</span> {errors.claimType}</p>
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
        <p className="char-counter">{form.description.trim().length} characters (minimum 20)</p>
      </Card>

      <Card title="A few quick declarations">
        <p className="field-hint" style={{ marginTop: 0 }}>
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
      <div className="yesno">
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

  function retry() {
    setGarages(null);
    setAttempt((a) => a + 1);
  }

  const city = form.policy?.city;
  const sorted = garages
    ? [...garages].sort((a, b) => {
        if (city && a.city === city && b.city !== city) return -1;
        if (city && b.city === city && a.city !== city) return 1;
        return a.city.localeCompare(b.city) || a.name.localeCompare(b.name);
      })
    : [];

  const selected = sorted.find((g) => g.garage_id === form.garageId);
  const garageRows = [];
  if (sorted.length) {
    let lastCity = null;
    for (const g of sorted) {
      const cityHeader = g.city !== lastCity ? g.city : null;
      lastCity = g.city;
      garageRows.push({ garage: g, cityHeader });
    }
  }

  return (
    <div>
      <Card title="Where would you like the vehicle repaired?">
        {loading ? (
          <Loading label="Finding garages near you…" />
        ) : error ? (
          <div>
            <div className="error-banner" role="alert">
              <span aria-hidden="true">⚠ </span>
              {error}
            </div>
            <Button variant="secondary" onClick={retry}>Try again</Button>
          </div>
        ) : sorted.length === 0 ? (
          <EmptyState title="No garages are listed right now.">
            Please try again in a moment — or continue and we'll help you find one.
          </EmptyState>
        ) : (
          <>
            <div className="select-list" role="radiogroup" aria-label="Choose a garage">
              {garageRows.map(({ garage: g, cityHeader }) => (
                <div key={g.garage_id}>
                  {cityHeader ? (
                      <p className="field-hint" style={{ margin: "var(--space-3) 0 var(--space-1)" }}>
                        {cityHeader === city ? `${cityHeader} — your city` : cityHeader}
                      </p>
                    ) : null}
                    <div
                      role="radio"
                      tabIndex={0}
                      aria-checked={form.garageId === g.garage_id}
                      className="select-card"
                      onClick={() => set({ garageId: g.garage_id })}
                      onKeyDown={(ev) => {
                        if (ev.key === " " || ev.key === "Enter") {
                          ev.preventDefault();
                          set({ garageId: g.garage_id });
                        }
                      }}
                    >
                      <span>
                        <span className="select-title">{g.name}</span>
                        <span className="select-sub"> — {g.city}</span>
                      </span>
                      {g.network ? (
                        <span className="badge badge-cashless">Cashless</span>
                      ) : (
                        <span className="badge badge-reimburse">Pay &amp; reimburse</span>
                      )}
                    </div>
                </div>
              ))}
            </div>
            {selected && !selected.network ? (
              <p className="field-hint" style={{ marginTop: "var(--space-3)" }}>
                At this garage you pay the bill yourself and we reimburse you. Cashless garages bill us directly.
              </p>
            ) : null}
          </>
        )}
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
        <p className="field-hint" style={{ marginTop: 0 }}>
          Tick what you have ready. You can still file the claim without everything — we'll just ask for the rest.
        </p>
        {required.map((code) => (
          <div className="check-item" key={code}>
            <input
              type="checkbox"
              id={`doc-${code}`}
              checked={form.docsSubmitted.includes(code)}
              onChange={() => toggle(code)}
            />
            <label htmlFor={`doc-${code}`}>
              <span className="check-name">{DOC_INFO[code]?.label || code}</span>
              <span className="check-desc">{DOC_INFO[code]?.desc || ""}</span>
            </label>
          </div>
        ))}
        <div className={`docs-summary ${missing.length ? "docs-summary-warn" : "docs-summary-ok"}`}>
          {missing.length
            ? `Still needed: ${missing.map((d) => DOC_INFO[d]?.label || d).join(", ")}`
            : "All required documents are ready — you're all set."}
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
        <p className="field-hint" style={{ marginTop: 0 }}>
          If the garage gave you a written estimate, add the main lines here. You can skip this if you don't have an
          estimate yet.
        </p>

        {rows.length === 0 ? (
          <EmptyState title="No estimate lines added yet.">
            You can skip this — or add the first line below.
          </EmptyState>
        ) : (
          rows.map((row, i) => (
            <div key={i} style={{ borderTop: "1px solid var(--clr-border)", paddingTop: "var(--space-3)", marginBottom: "var(--space-3)" }}>
              <Field label="What needs repair or replacement">
                <input
                  type="text"
                  value={row.item}
                  maxLength={120}
                  placeholder="e.g. Front bumper"
                  onChange={(e) => updateRow(i, { item: e.target.value })}
                />
              </Field>
              <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "flex-end", flexWrap: "wrap" }}>
                <div className="field" style={{ flex: "1 1 140px" }}>
                  <label className="field-label" htmlFor={`pt-${i}`}>Type</label>
                  <select id={`pt-${i}`} value={row.partType} onChange={(e) => updateRow(i, { partType: e.target.value })}>
                    {PART_TYPES.map((pt) => (
                      <option key={pt} value={pt}>{pt}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ flex: "1 1 120px" }}>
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

        <Button variant="secondary" onClick={addRow}>+ Add a line</Button>

        {total > 0 ? (
          <table className="estimate-table" style={{ marginTop: "var(--space-4)" }}>
            <tfoot>
              <tr>
                <td>Total (before deductions)</td>
                <td className="num">{inr(total)}</td>
              </tr>
            </tfoot>
          </table>
        ) : null}
      </Card>
      <WizardNav onBack={onBack} onNext={onNext} nextLabel="Continue" />
    </div>
  );
}

// ---- Step 6: Photos ----

function PhotosStep({ form, set, onNext, onBack }) {
  const [error, setError] = useState("");

  function handleFiles(e) {
    setError("");
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const accepted = [];
    for (const f of files) {
      if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) {
        setError(`"${f.name}" isn't a PNG, JPEG or WebP image. Please pick a photo in one of those formats.`);
        continue;
      }
      if (f.size > MAX_PHOTO_BYTES) {
        setError(`"${f.name}" is larger than ${MAX_PHOTO_MB} MB. Please choose a smaller photo.`);
        continue;
      }
      accepted.push(f);
    }
    if (accepted.length) {
      set({
        photos: [
          ...form.photos,
          ...accepted.map((f) => ({ file: f, url: URL.createObjectURL(f) })),
        ],
      });
    }
  }

  function remove(i) {
    set({ photos: form.photos.filter((_, idx) => idx !== i) });
  }

  return (
    <div>
      <Card title="Photos of the damage (optional)">
        <p className="field-hint" style={{ marginTop: 0 }}>
          Clear photos of the damage help us settle faster. PNG, JPEG or WebP, up to {MAX_PHOTO_MB} MB each.
        </p>

        {form.photos.length > 0 ? (
          <div className="photo-grid" style={{ marginBottom: "var(--space-4)" }}>
            {form.photos.map((p, i) => (
              <div className="photo-item" key={i}>
                <img className="photo-thumb" src={p.url} alt={`Damage photo ${i + 1}`} />
                <button type="button" className="photo-remove" onClick={() => remove(i)} aria-label={`Remove photo ${i + 1}`}>
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <label className="btn btn-secondary btn-block" style={{ cursor: "pointer" }}>
          {form.photos.length ? "Add more photos" : "Choose photos"}
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={handleFiles} style={{ display: "none" }} />
        </label>
        {error ? (
          <p className="field-error" role="alert">
            <span aria-hidden="true">⚠</span> {error}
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
  const garage = form.garageId; // name shown below via stored selection
  const estimateTotal = form.estimate.reduce(
    (s, r) => s + (r.item.trim() && r.amount !== "" ? Math.max(0, Math.round(Number(r.amount) || 0)) : 0),
    0,
  );

  return (
    <div>
      <Card title="Check everything before you submit">
        <ReviewSection title="Policy" onEdit={() => goTo(1)}>
          {form.policyNo} · {form.policy?.reg_no} · {form.policy?.make_model}
        </ReviewSection>
        <ReviewSection title="Incident" onEdit={() => goTo(2)}>
          {CLAIM_TYPE_LABELS[form.claimType]} on {humanDate(form.incidentDate)} — {form.description.trim()}
        </ReviewSection>
        <ReviewSection title="Garage" onEdit={() => goTo(3)}>
          {garage}
        </ReviewSection>
        <ReviewSection title="Documents" onEdit={() => goTo(4)}>
          {form.docsSubmitted.length
            ? form.docsSubmitted.map((d) => DOC_INFO[d]?.label || d).join(", ")
            : "None ticked yet"}
          {missingDocs.length ? ` · Still needed: ${missingDocs.join(", ")}` : ""}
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
          <span className="warn-title">You can still submit now</span>
          We'll mark your claim as "documents needed" for: {missingDocs.map((d) => DOC_INFO[d]?.label || d).join(", ")}.
        </div>
      ) : null}

      <WizardNav onBack={onBack} onNext={onSubmit} nextLabel={submitting ? "Submitting…" : "Submit claim"} nextDisabled={submitting} />
    </div>
  );
}

function ReviewSection({ title, onEdit, children }) {
  return (
    <div className="review-section" style={{ marginBottom: "var(--space-4)" }}>
      <h3>
        {title}{" "}
        <button type="button" className="btn-link review-edit" onClick={onEdit}>
          Edit
        </button>
      </h3>
      <p style={{ margin: 0 }}>{children}</p>
    </div>
  );
}
