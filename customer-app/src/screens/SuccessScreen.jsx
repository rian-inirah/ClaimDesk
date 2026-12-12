import { useState } from "react";
import Card from "../components/Card";
import Button from "../components/Button";
import StatusPill from "../components/StatusPill";
import { inr } from "../lib/format";
import { statusInfo } from "../lib/status";

export default function SuccessScreen({ result, estimateTotal }) {
  const [copied, setCopied] = useState(false);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(result.claim_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable — the ID is selectable anyway
    }
  }

  const missing = result.missing_documents || [];

  return (
    <div>
      <Card>
        <h1 style={{ fontSize: 20 }}>We've received your claim</h1>
        <p style={{ color: "var(--clr-text-2)", marginTop: 0 }}>
          Keep this claim ID safe — you'll use it to track your claim.
        </p>
        <div>
          <span className="success-id mono">{result.claim_id}</span>
          <Button variant="secondary" className="copy-btn" onClick={copyId}>
            {copied ? "Copied ✓" : "Copy"}
          </Button>
        </div>
        <div style={{ marginTop: "var(--space-3)" }}>
          <StatusPill status={result.status} />
        </div>

        {missing.length > 0 ? (
          <div className="warn-banner" style={{ marginTop: "var(--space-4)" }}>
            <span className="warn-title">We still need from you</span>
            {missing.join(", ")} — send these to us and we'll start the review.
          </div>
        ) : null}

        {result.estimated_payable_inr != null && result.estimated_payable_inr > 0 ? (
          <div style={{ marginTop: "var(--space-4)" }}>
            <table className="fact-list">
              <tbody>
                {estimateTotal > 0 ? (
                  <tr>
                    <th scope="row">Estimate you gave</th>
                    <td>{inr(estimateTotal)}</td>
                  </tr>
                ) : null}
                <tr>
                  <th scope="row">Estimated payable</th>
                  <td>
                    <strong>{inr(result.estimated_payable_inr)}</strong>{" "}
                    <span style={{ color: "var(--clr-text-2)", fontWeight: 400 }}>(before depreciation)</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>

      <Card title="What happens next">
        <ul className="next-steps">
          {statusInfo(result.status).next ? <li>{statusInfo(result.status).next}</li> : null}
          <li>Our team reviews your claim — you can check progress anytime under "Track a claim".</li>
          <li>We'll update you here the moment anything changes. No need to call.</li>
        </ul>
      </Card>

      <a className="btn btn-primary btn-block" href={`#/track/${result.claim_id}`}>
        Track this claim
      </a>
    </div>
  );
}
