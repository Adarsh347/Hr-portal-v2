import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import "./ProposalDetails.css";

const STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "DECLINED", label: "Declined" },
  { value: "EXPIRED", label: "Expired" },
];

function ProposalDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [proposal, setProposal] = useState(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingStatus, setSavingStatus] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadProposal = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get(`proposals/${id}/`);
      setProposal(response.data);
      setStatus(response.data.status);
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail || "Failed to load proposal."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProposal();
  }, [id]);

  const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const getStatusLabel = (value) => {
    return (
      STATUS_OPTIONS.find((option) => option.value === value)?.label ||
      value
    );
  };

  const handleStatusChange = async (event) => {
    const newStatus = event.target.value;

    try {
      setSavingStatus(true);
      setError("");
      setSuccess("");

      const response = await api.patch(`proposals/${id}/`, {
        status: newStatus,
      });

      setProposal(response.data);
      setStatus(response.data.status);
      setSuccess("Proposal status updated successfully.");
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail ||
          "Failed to update proposal status."
      );
    } finally {
      setSavingStatus(false);
    }
  };

  const handleDelete = async () => {
    const confirmed = window.confirm(
      `Delete proposal ${proposal.proposal_number}?`
    );

    if (!confirmed) return;

    try {
      setDeleting(true);
      setError("");

      await api.delete(`proposals/${id}/`);
      navigate("/proposals");
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail || "Failed to delete proposal."
      );
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="proposal-details-page">
        <div className="proposal-details-empty">
          Loading proposal...
        </div>
      </div>
    );
  }

  if (error && !proposal) {
    return (
      <div className="proposal-details-page">
        <div className="proposal-details-alert">
          {error}
        </div>

        <Link to="/proposals" className="secondary-button">
          Back to Proposals
        </Link>
      </div>
    );
  }

  if (!proposal) {
    return null;
  }

  return (
    <div className="proposal-details-page">
      <div className="proposal-details-header">
        <div>
          <Link to="/proposals" className="back-link">
            ← Back to Proposals
          </Link>

          <h1>{proposal.proposal_number}</h1>

          <p>
            Proposal details and pricing information.
          </p>
        </div>

        <div className="proposal-header-actions">
          <Link
            to={`/proposals/${proposal.id}/edit`}
            className="secondary-button"
          >
            Edit Proposal
          </Link>

          <button
            type="button"
            className="danger-button"
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>

      {error && (
        <div className="proposal-details-alert">
          {error}
        </div>
      )}

      {success && (
        <div className="proposal-details-success">
          {success}
        </div>
      )}

      <div className="proposal-details-grid">
        <section className="proposal-card">
          <div className="proposal-card-header">
            <h2>Proposal Information</h2>
          </div>

          <div className="proposal-info-grid">
            <div className="proposal-info-item">
              <span className="proposal-label">Proposal Number</span>
              <strong>{proposal.proposal_number}</strong>
            </div>

            <div className="proposal-info-item">
              <span className="proposal-label">Status</span>

              <select
                value={status}
                onChange={handleStatusChange}
                disabled={savingStatus}
                className="proposal-status-select"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                  >
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="proposal-info-item">
              <span className="proposal-label">Issue Date</span>
              <strong>{proposal.issue_date || "Not set"}</strong>
            </div>

            <div className="proposal-info-item">
              <span className="proposal-label">Expiry Date</span>
              <strong>
                {proposal.expiry_date || "Not set"}
              </strong>
            </div>
          </div>
        </section>

        <section className="proposal-card">
          <div className="proposal-card-header">
            <h2>Client & Project</h2>
          </div>

          <div className="proposal-info-grid">
            <div className="proposal-info-item">
              <span className="proposal-label">Client</span>
              <strong>
                {proposal.client_name || "No client"}
              </strong>
            </div>

            <div className="proposal-info-item">
              <span className="proposal-label">Project</span>
              <strong>
                {proposal.project_name || "No project"}
              </strong>
            </div>

            <div className="proposal-info-item">
              <span className="proposal-label">Estimate</span>
              <strong>
                {proposal.estimate_number || "No estimate"}
              </strong>
            </div>

            <div className="proposal-info-item">
              <span className="proposal-label">Created By</span>
              <strong>
                {proposal.created_by_name ||
                  `User #${proposal.created_by || "-"}`}
              </strong>
            </div>
          </div>
        </section>
      </div>

      <section className="proposal-card">
        <div className="proposal-card-header">
          <h2>Proposal Items</h2>
        </div>

        {proposal.items && proposal.items.length > 0 ? (
          <div className="proposal-items-wrapper">
            <table className="proposal-items-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Description</th>
                  <th>Quantity</th>
                  <th>Unit Price</th>
                  <th>Amount</th>
                </tr>
              </thead>

              <tbody>
                {proposal.items.map((item, index) => (
                  <tr key={item.id || index}>
                    <td>{index + 1}</td>
                    <td>{item.description}</td>
                    <td>{item.quantity}</td>
                    <td>
                      ₹{formatCurrency(item.unit_price)}
                    </td>
                    <td>
                      ₹{formatCurrency(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="proposal-no-items">
            No items have been added to this proposal.
          </div>
        )}
      </section>

      <section className="proposal-card proposal-financial-card">
        <div className="proposal-totals">
          <div className="proposal-total-row">
            <span>Subtotal</span>
            <strong>
              ₹{formatCurrency(proposal.subtotal)}
            </strong>
          </div>

          <div className="proposal-total-row">
            <span>Discount</span>
            <strong>
              ₹{formatCurrency(proposal.discount)}
            </strong>
          </div>

          <div className="proposal-total-row">
            <span>Tax</span>
            <strong>
              ₹{formatCurrency(proposal.tax)}
            </strong>
          </div>

          <div className="proposal-total-row proposal-grand-total">
            <span>Total</span>
            <strong>
              ₹{formatCurrency(proposal.total)}
            </strong>
          </div>
        </div>
      </section>

      <div className="proposal-details-grid">
        <section className="proposal-card">
          <div className="proposal-card-header">
            <h2>Notes</h2>
          </div>

          <div className="proposal-text-content">
            {proposal.notes ? (
              <p>{proposal.notes}</p>
            ) : (
              <span className="proposal-muted">
                No notes added.
              </span>
            )}
          </div>
        </section>

        <section className="proposal-card">
          <div className="proposal-card-header">
            <h2>Terms & Conditions</h2>
          </div>

          <div className="proposal-text-content">
            {proposal.terms ? (
              <p>{proposal.terms}</p>
            ) : (
              <span className="proposal-muted">
                No terms added.
              </span>
            )}
          </div>
        </section>
      </div>

      <div className="proposal-footer">
        <span>
          Status:{" "}
          <strong>{getStatusLabel(proposal.status)}</strong>
        </span>

        <span>
          Last updated:{" "}
          {proposal.updated_at
            ? new Date(proposal.updated_at).toLocaleString(
                "en-IN"
              )
            : "-"}
        </span>
      </div>
    </div>
  );
}

export default ProposalDetails;