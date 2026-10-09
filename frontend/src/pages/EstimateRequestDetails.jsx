import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import "./EstimateRequestDetails.css";

const statusLabels = {
  PENDING: "Pending",
  IN_REVIEW: "In Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PROJECT_CREATED: "Project Created",
};

function formatDate(value) {
  if (!value) return "Not specified";
  return new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString("en-IN");
}

function getApiError(error) {
  const data = error?.response?.data;
  if (!data) return "Unable to complete this action. Please try again.";
  if (typeof data === "string") return data;
  if (data.detail || data.message) return data.detail || data.message;
  return Object.entries(data)
    .flatMap(([field, messages]) => {
      const values = Array.isArray(messages) ? messages : [messages];
      return values.map((message) => `${field.replaceAll("_", " ")}: ${message}`);
    })
    .join(" ");
}

function EstimateRequestDetails() {
  const { id } = useParams();
  const [request, setRequest] = useState(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const loadRequest = useCallback(async () => {
    try {
      const response = await api.get(`estimates/requests/${id}/`);
      setError("");
      setRequest(response.data);
      setReviewNotes(response.data.review_notes || "");
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadRequest();
  }, [loadRequest]);

  async function runAction(action, payload = {}) {
    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await api.post(
        `estimates/requests/${id}/${action}/`,
        payload
      );
      if (action === "create-estimate") {
        setRequest((current) => ({ ...current, estimate: response.data.id }));
        setSuccessMessage("Draft estimate created. Add pricing and review it before sending.");
      } else {
        setRequest(response.data);
        setReviewNotes(response.data.review_notes || "");
        setSuccessMessage("Request updated successfully.");
      }
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSaving(false);
    }
  }

  function handleReject() {
    if (!rejectionReason.trim()) {
      setError("Enter a rejection reason before rejecting this request.");
      return;
    }
    runAction("reject", {
      rejection_reason: rejectionReason.trim(),
      review_notes: reviewNotes,
    });
  }

  if (loading) {
    return <div className="estimate-request-details-page">Loading request…</div>;
  }

  if (!request) {
    return (
      <div className="estimate-request-details-page">
        <div className="staff-request-alert" role="alert">{error || "Estimate request not found."}</div>
        <Link to="/estimate-requests" className="estimate-request-back-link">← Back to requests</Link>
      </div>
    );
  }

  const status = request.status;

  return (
    <div className="estimate-request-details-page">
      <header className="estimate-request-detail-header">
        <div>
          <Link to="/estimate-requests" className="estimate-request-back-link">← Back to requests</Link>
          <h1>Request #{request.id}: {request.requested_project_name}</h1>
          <span className={`request-status request-status-${status.toLowerCase()}`}>
            {statusLabels[status] || status}
          </span>
        </div>
      </header>

      {error && <div className="staff-request-alert" role="alert">{error}</div>}
      {successMessage && <div className="staff-request-success" role="status">{successMessage}</div>}

      <section className="estimate-request-detail-card">
        <div className="estimate-request-detail-grid">
          <div><span>Client</span><strong>{request.client_name || `Client #${request.client}`}</strong></div>
          <div><span>Submitted by</span><strong>{request.submitted_by_name || "Client user"}</strong></div>
          <div><span>Submitted</span><strong>{formatDate(request.created_at)}</strong></div>
          <div><span>Requested budget</span><strong>{request.requested_budget ? `₹${request.requested_budget}` : "Not specified"}</strong></div>
          <div><span>Desired start</span><strong>{formatDate(request.desired_start_date)}</strong></div>
          <div><span>Desired deadline</span><strong>{formatDate(request.desired_deadline)}</strong></div>
        </div>

        <section className="estimate-request-description">
          <h2>Request details</h2>
          <p>{request.description}</p>
        </section>

        {request.reviewed_by_name && (
          <div className="estimate-request-review-meta">
            Reviewed by {request.reviewed_by_name}
            {request.reviewed_at && <> · {formatDate(request.reviewed_at)}</>}
          </div>
        )}

        {(status === "PENDING" || status === "IN_REVIEW") && (
          <div className="estimate-request-review-fields">
            <label className="staff-request-field">
              <span>Review notes</span>
              <textarea
                rows={4}
                value={reviewNotes}
                onChange={(event) => setReviewNotes(event.target.value)}
                placeholder="Add internal notes for this review."
              />
            </label>
            {status === "IN_REVIEW" && (
              <label className="staff-request-field">
                <span>Rejection reason <b aria-hidden="true">*</b></span>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(event) => setRejectionReason(event.target.value)}
                  placeholder="Required only if rejecting the request."
                />
              </label>
            )}
          </div>
        )}

        {request.review_notes && !["PENDING", "IN_REVIEW"].includes(status) && (
          <section className="estimate-request-feedback-block">
            <h2>Review notes</h2>
            <p>{request.review_notes}</p>
          </section>
        )}

        {request.rejection_reason && (
          <section className="estimate-request-feedback-block estimate-request-rejection-block">
            <h2>Rejection reason</h2>
            <p>{request.rejection_reason}</p>
          </section>
        )}

        <div className="estimate-request-actions">
          {status === "PENDING" && (
            <button
              className="request-action-button"
              type="button"
              disabled={saving}
              onClick={() => runAction("review", { review_notes: reviewNotes })}
            >
              {saving ? "Updating…" : "Move to In Review"}
            </button>
          )}
          {status === "IN_REVIEW" && (
            <>
              <button
                className="request-action-button request-action-approve"
                type="button"
                disabled={saving}
                onClick={() => runAction("approve", { review_notes: reviewNotes })}
              >
                {saving ? "Updating…" : "Approve Request"}
              </button>
              <button
                className="request-action-button request-action-reject"
                type="button"
                disabled={saving}
                onClick={handleReject}
              >
                {saving ? "Updating…" : "Reject Request"}
              </button>
            </>
          )}
          {status === "APPROVED" && !request.project && (
            <button
              className="request-action-button"
              type="button"
              disabled={saving}
              onClick={() => runAction("generate-project")}
            >
              {saving ? "Generating…" : "Generate Project"}
            </button>
          )}
          {status === "APPROVED" && !request.estimate && (
            <button
              className="request-action-button"
              type="button"
              disabled={saving}
              onClick={() => runAction("create-estimate")}
            >
              {saving ? "Creating…" : "Create Draft Estimate"}
            </button>
          )}
        </div>
      </section>

      {request.estimate && (
        <section className="estimate-request-project-card">
          <div className="estimate-request-project-heading">
            <div>
              <span>Linked estimate</span>
              <h2>Estimate #{request.estimate}</h2>
            </div>
          </div>
          <Link to={`/estimates/${request.estimate}`} className="estimate-request-project-link">
            Open draft estimate →
          </Link>
        </section>
      )}

      {request.project && (
        <section className="estimate-request-project-card">
          <div className="estimate-request-project-heading">
            <div>
              <span>Generated project</span>
              <h2>{request.project_name || request.requested_project_name}</h2>
            </div>
            <span className="project-status-pill">{request.project_status || "Project created"}</span>
          </div>
          <div className="estimate-request-detail-grid">
            <div><span>Project ID</span><strong>{request.project}</strong></div>
            <div><span>Project code</span><strong>{request.project_code || "—"}</strong></div>
            <div><span>Client</span><strong>{request.client_name || `Client #${request.client}`}</strong></div>
            <div><span>Budget</span><strong>{request.requested_budget ? `₹${request.requested_budget}` : "₹0.00"}</strong></div>
            <div><span>Start date</span><strong>{formatDate(request.desired_start_date)}</strong></div>
            <div><span>Deadline</span><strong>{formatDate(request.desired_deadline)}</strong></div>
          </div>
          <Link to={`/projects/${request.project}`} className="estimate-request-project-link">
            Open project details →
          </Link>
        </section>
      )}
    </div>
  );
}

export default EstimateRequestDetails;
