import { useEffect, useState } from "react";
import { getClaim, photoUrl } from "../api/client";
import { inr, humanDate, humanDateTime } from "../lib/format";
import { statusInfo, journeyStages, CLAIM_TYPE_LABELS, EVENT_LINES } from "../lib/status";
import { docLabel } from "../lib/docs";
import Card from "../components/Card";
import Field from "../components/Field";
import Button from "../components/Button";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import StatusPill from "../components/StatusPill";
import Timeline from "../components/Timeline";

export default function TrackClaim({ initialId = "" }) {
  const [input, setInput] = useState(initialId);
  const [claim, setClaim] = useState(null);
  const [loading, setLoading] = useState(Boolean(initialId));
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const id = initialId.trim();
    if (!id) {
      setLoading(false);
      setClaim(null);
      setError("");
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    getClaim(id)
      .then((data) => {
        if (!cancelled) setClaim(data);
      })
      .catch((e) => {
        if (!cancelled) {
          setClaim(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialId, attempt]);

  function lookup(e) {
    e.preventDefault();
    const id = input.trim();
    if (!id) return;
    // Re-trigger the effect even if the same ID is entered again (retry).
    if (id.toUpperCase() === initialId.trim().toUpperCase()) {
      setAttempt((a) => a + 1);
    } else {
      window.location.hash = `#/track/${encodeURIComponent(id)}`;
    }
  }

  return (
    <div>
      <Card title="Track your claim">
        <form onSubmit={lookup}>
          <Field label="Claim ID" hint="It looks like CL-0101 and was shown when you filed.">
            <input
              type="text"
              className="mono"
              value={input}
              onChange={(e) => setInput(e.target.value.toUpperCase())}
              placeholder="CL-0101"
              autoComplete="off"
              autoCapitalize="characters"
            />
          </Field>
          <Button variant="primary" block type="submit" disabled={!input.trim() || loading}>
            {loading ? "Looking it up…" : "Find my claim"}
          </Button>
        </form>
      </Card>

      {loading ? <Loading label="Finding your claim…" /> : null}

      {!loading && error ? (
        <Card>
          <EmptyState title={error}>
            Check the claim ID and try again — it's in the confirmation you got when you filed.
          </EmptyState>
          <Button variant="secondary" block onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </Button>
        </Card>
      ) : null}

      {!loading && !error && claim ? <ClaimDetail claim={claim} /> : null}
    </div>
  );
}

function ClaimDetail({ claim }) {
  const info = statusInfo(claim.status);
  const stages = journeyStages(claim);
  const missing = claim.missing_documents || [];
  const hasEstimate = (claim.estimate || []).length > 0;

  return (
    <div>
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "var(--space-3)", flexWrap: "wrap" }}>
          <h1 style={{ fontSize: 20 }} className="mono">
            {claim.claim_id}
          </h1>
          <StatusPill status={claim.status} />
        </div>
        <h2 style={{ fontSize: 17 }}>{info.headline}</h2>
        <p style={{ color: "var(--clr-text-2)", margin: 0 }}>{info.next}</p>
      </Card>

      {missing.length > 0 ? (
        <div className="warn-banner">
          <span className="warn-title">What we need from you</span>
          Please send us: {missing.map(docLabel).join(", ")}.
        </div>
      ) : null}

      <Card title="Where things stand">
        <Timeline stages={stages} />
      </Card>

      <Card title="Your claim">
        <table className="fact-list">
          <tbody>
            <tr><th scope="row">Claim type</th><td>{CLAIM_TYPE_LABELS[claim.claim_type] || claim.claim_type}</td></tr>
            <tr><th scope="row">Incident date</th><td>{humanDate(claim.incident_date)}</td></tr>
            <tr><th scope="row">Filed</th><td>{humanDateTime(claim.reported_at)}</td></tr>
            <tr><th scope="row">Policyholder</th><td>{claim.holder_first_name}</td></tr>
            <tr><th scope="row">Vehicle</th><td>{claim.make_model} <span className="mono">({claim.reg_no})</span></td></tr>
            <tr><th scope="row">Garage</th><td>
              {claim.garage_name}, {claim.garage_city}{" "}
              {claim.garage_network
                ? <span className="badge badge-cashless">Cashless</span>
                : <span className="badge badge-reimburse">Pay &amp; reimburse</span>}
            </td></tr>
          </tbody>
        </table>
      </Card>

      {hasEstimate ? (
        <Card title="Estimate">
          <table className="estimate-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Type</th>
                <th scope="col" className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {claim.estimate.map((e, i) => (
                <tr key={i}>
                  <td>{e.item}</td>
                  <td>{e.part_type}</td>
                  <td className="num">{inr(e.amount_inr)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}>Total</td>
                <td className="num">{inr(claim.estimate_total_inr)}</td>
              </tr>
              <tr>
                <td colSpan={2}>Estimated payable <span style={{ fontWeight: 400, color: "var(--clr-text-2)" }}>(before depreciation)</span></td>
                <td className="num">{inr(claim.estimated_payable_inr)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="payable-note">
            {claim.approved_amount_inr != null
              ? `Approved amount: ${inr(claim.approved_amount_inr)}`
              : "The final payable amount is confirmed after review."}
          </p>
        </Card>
      ) : null}

      <Card title={`Photos (${(claim.photos || []).length})`}>
        {(claim.photos || []).length === 0 ? (
          <EmptyState title="No photos were added to this claim.">
            If you have damage photos, our support team can add them for you.
          </EmptyState>
        ) : (
          <div className="photo-grid">
            {claim.photos.map((p) => (
              <a key={p.id} href={photoUrl(p)} target="_blank" rel="noreferrer">
                <img className="photo-thumb" src={photoUrl(p)} alt={`Photo: ${p.filename}`} />
              </a>
            ))}
          </div>
        )}
      </Card>

      <Card title="Updates">
        {(claim.timeline || []).length === 0 ? (
          <EmptyState title="No updates yet — we'll post them here as your claim moves along." />
        ) : (
          <ul className="event-feed">
            {[...claim.timeline].reverse().map((ev) => (
              <li key={ev.id}>
                <div>{EVENT_LINES[ev.event_type] || "Update"}</div>
                <div className="event-when">{humanDateTime(ev.created_at)}</div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
