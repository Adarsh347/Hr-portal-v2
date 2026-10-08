import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import "./ClientEstimateRequests.css";

const emptyForm = {
  requested_project_name: "",
  description: "",
  requested_budget: "",
  desired_start_date: "",
  desired_deadline: "",
};

const statusLabels = {
  PENDING: "Pending",
  IN_REVIEW: "In Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PROJECT_CREATED: "Project Created",
};

function formatDate(value) {
  if (!value) return "Not specified";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN");
}

function getApiError(error) {
  const data = error?.response?.data;
  if (!data) return "Unable to complete your request. Please try again.";
  if (typeof data === "string") return data;
  if (data.detail || data.message) return data.detail || data.message;
  return Object.entries(data)
    .flatMap(([field, messages]) => {
      const values = Array.isArray(messages) ? messages : [messages];
      return values.map((message) => `${field.replaceAll("_", " ")}: ${message}`);
    })
    .join(" ");
}

function ClientEstimateRequests() {
  const [requests, setRequests] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pageError, setPageError] = useState("");
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function loadRequests() {
    try {
      const response = await api.get("estimates/requests/");
      setPageError("");
      setRequests(response.data || []);
    } catch (error) {
      setPageError(getApiError(error));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRequests();
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFormError("");
    setSuccessMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setFormError("");
    setSuccessMessage("");

    const payload = {
      requested_project_name: form.requested_project_name.trim(),
      description: form.description.trim(),
      requested_budget: form.requested_budget || null,
      desired_start_date: form.desired_start_date || null,
      desired_deadline: form.desired_deadline || null,
    };

    try {
      const response = await api.post("estimates/requests/", payload);
      setForm(emptyForm);
      setSuccessMessage("Your estimate request was submitted.");
      await loadRequests();

      if (response.data?.id) {
        const detailResponse = await api.get(
          `estimates/requests/${response.data.id}/`
        );
        setSelectedRequest(detailResponse.data);
      }
    } catch (error) {
      setFormError(getApiError(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function viewRequest(requestId) {
    setLoadingDetail(true);
    setPageError("");
    try {
      const response = await api.get(`estimates/requests/${requestId}/`);
      setSelectedRequest(response.data);
    } catch (error) {
      setPageError(getApiError(error));
    } finally {
      setLoadingDetail(false);
    }
  }

  return (
    <div className="client-estimate-requests-page">
      <header className="client-request-header">
        <div>
          <h1>Estimate Requests</h1>
          <p>Tell us what you need and follow your request through review.</p>
        </div>
        <Link className="client-request-secondary-link" to="/client-estimates">
          View Estimates
        </Link>
      </header>

      {pageError && <div className="request-alert request-alert-error" role="alert">{pageError}</div>}
      {successMessage && <div className="request-alert request-alert-success" role="status">{successMessage}</div>}

      <section className="client-request-panel">
        <div className="client-request-section-heading">
          <div>
            <h2>Request an Estimate</h2>
            <p>Share a project name and a short description to get started.</p>
          </div>
        </div>

        {formError && <div className="request-alert request-alert-error" role="alert">{formError}</div>}

        <form onSubmit={handleSubmit}>
          <div className="request-form-grid">
            <label className="request-field request-field-full">
              <span>Project name <b aria-hidden="true">*</b></span>
              <input
                name="requested_project_name"
                value={form.requested_project_name}
                onChange={handleChange}
                maxLength={200}
                required
                placeholder="e.g. Employee portal redesign"
              />
            </label>

            <label className="request-field request-field-full">
              <span>What do you need? <b aria-hidden="true">*</b></span>
              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                required
                rows={5}
                placeholder="Describe the work, goals, or key requirements."
              />
            </label>

            <label className="request-field">
              <span>Estimated budget (₹)</span>
              <input
                name="requested_budget"
                type="number"
                min="0"
                step="0.01"
                value={form.requested_budget}
                onChange={handleChange}
                placeholder="Optional"
              />
            </label>

            <label className="request-field">
              <span>Desired start date</span>
              <input
                name="desired_start_date"
                type="date"
                value={form.desired_start_date}
                onChange={handleChange}
              />
            </label>

            <label className="request-field">
              <span>Desired deadline</span>
              <input
                name="desired_deadline"
                type="date"
                min={form.desired_start_date || undefined}
                value={form.desired_deadline}
                onChange={handleChange}
              />
            </label>
          </div>

          <div className="request-form-actions">
            <button className="request-primary-button" type="submit" disabled={submitting}>
              {submitting ? "Submitting…" : "Submit Request"}
            </button>
          </div>
        </form>
      </section>

      <section className="client-request-panel">
        <div className="client-request-section-heading">
          <div>
            <h2>Your Requests</h2>
            <p>Review the current status and any staff feedback.</p>
          </div>
          <span className="request-count">{requests.length} {requests.length === 1 ? "request" : "requests"}</span>
        </div>

        {loading ? (
          <p className="request-muted">Loading your requests…</p>
        ) : requests.length === 0 ? (
          <div className="request-empty-state">
            <h3>No estimate requests yet</h3>
            <p>Submit the form above and your request will appear here.</p>
          </div>
        ) : (
          <div className="client-request-list">
            {requests.map((request) => (
              <article className="client-request-card" key={request.id}>
                <div className="client-request-card-heading">
                  <div>
                    <span className="request-id">Request #{request.id}</span>
                    <h3>{request.requested_project_name}</h3>
                  </div>
                  <span className={`request-status request-status-${request.status.toLowerCase()}`}>
                    {statusLabels[request.status] || request.status}
                  </span>
                </div>
                <p className="client-request-summary">{request.description}</p>
                <div className="client-request-card-meta">
                  <span>Submitted {formatDate(request.created_at?.slice(0, 10))}</span>
                  {request.requested_budget && <span>Budget ₹{request.requested_budget}</span>}
                </div>
                <button
                  type="button"
                  className="request-text-button"
                  onClick={() => viewRequest(request.id)}
                  disabled={loadingDetail}
                >
                  {loadingDetail && selectedRequest?.id === request.id ? "Loading…" : "View request details"}
                </button>
              </article>
            ))}
          </div>
        )}

        {selectedRequest && (
          <section className="client-request-detail" aria-live="polite">
            <div className="client-request-section-heading">
              <div>
                <span className="request-id">Request #{selectedRequest.id}</span>
                <h3>{selectedRequest.requested_project_name}</h3>
              </div>
              <span className={`request-status request-status-${selectedRequest.status.toLowerCase()}`}>
                {statusLabels[selectedRequest.status] || selectedRequest.status}
              </span>
            </div>
            <p>{selectedRequest.description}</p>
            <div className="request-detail-grid">
              <div><span>Requested budget</span><strong>{selectedRequest.requested_budget ? `₹${selectedRequest.requested_budget}` : "Not specified"}</strong></div>
              <div><span>Desired start</span><strong>{formatDate(selectedRequest.desired_start_date)}</strong></div>
              <div><span>Desired deadline</span><strong>{formatDate(selectedRequest.desired_deadline)}</strong></div>
              <div><span>Submitted</span><strong>{formatDate(selectedRequest.created_at?.slice(0, 10))}</strong></div>
            </div>
            {selectedRequest.review_notes && (
              <div className="request-feedback-block">
                <h4>Review notes</h4>
                <p>{selectedRequest.review_notes}</p>
              </div>
            )}
            {selectedRequest.rejection_reason && (
              <div className="request-feedback-block request-feedback-rejection">
                <h4>Rejection reason</h4>
                <p>{selectedRequest.rejection_reason}</p>
              </div>
            )}
            {selectedRequest.project && (
              <div className="request-generated-project">
                <h4>Generated project</h4>
                <p>
                  <Link to={`/client-projects/${selectedRequest.project}`}>
                    {selectedRequest.project_name || `Project #${selectedRequest.project}`}
                  </Link>
                  {selectedRequest.project_code && <span> · {selectedRequest.project_code}</span>}
                </p>
              </div>
            )}
          </section>
        )}
      </section>
    </div>
  );
}

export default ClientEstimateRequests;
