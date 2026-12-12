import { useState } from "react";
import Card from "../components/Card";
import Button from "../components/Button";
import StatusPill from "../components/StatusPill";
import { inr } from "../lib/format";
import { statusInfo } from "../lib/status";
import { CheckCircleIcon } from "../components/Icons";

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
      <Card className="success-card">
        <div className="success-hero">
          <span className="success-icon" aria-hidden="true">
            <CheckCircleIcon size={30} />
          </span>
          <h1 className="success-title">We've received your claim</h1>
          <p className="success-sub">
            Keep this claim ID safe — you'll use it to track your claim and in any conversation with us.
          </p>
        </div>

        <div className="success-id-row">
          <span className="success-id mono">{result.claim_id}</span>
          <Button variant="secondary" onClick={copyId}>
            {copied ? "Copied ✓" : "Copy ID"}
          </Button>
        </div>
        <div className="success-pill-row">
          <StatusPill status={result.status} />
        </div>

        {missing.length > 0 ? (
          <div className="warn-banner">
            <span className="warn-title">We still need from you</span>
            {missing.join(", ")} — send these to us and we'll start the review.
          </div>
        ) : null}

        {result.estimated_payable_inr != null && result.estimated_payable_inr > 0 ? (
          <table className="fact-list success-facts">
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
                  <span className="fact-dim">(before depreciation)</span>
                </td>
              </tr>
            </tbody>
          </table>
        ) : null}
      </Card>

      <Card title="What happens next">
        <ol className="next-steps">
          {statusInfo(result.status).next ? <li>{statusInfo(result.status).next}</li> : null}
          <li>Our team reviews your claim — you can check progress anytime under "Track a claim".</li>
          <li>We'll update you here the moment anything changes. No need to call.</li>
        </ol>
      </Card>

      <div className="success-actions">
        <a className="btn btn-primary btn-block" href={`#/track/${result.claim_id}`}>
          Track this claim
        </a>
        <a className="btn btn-secondary btn-block" href="#/">
          Back to home
        </a>
      </div>
    </div>
  );
}
