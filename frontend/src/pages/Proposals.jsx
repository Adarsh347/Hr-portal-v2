import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import "./Proposals.css";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "DECLINED", label: "Declined" },
  { value: "EXPIRED", label: "Expired" },
];

function Proposals() {
  const [proposals, setProposals] = useState([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProposals = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("proposals/", {
        params: status
          ? { status }
          : {},
      });

      setProposals(
        response.data.results ||
          response.data
      );
    } catch (err) {
      console.error(err);

      setError(
        err.response?.data?.detail ||
          "Failed to load proposals."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProposals();
  }, [status]);

  const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString(
      "en-IN",
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    );
  };

  const getStatusLabel = (value) => {
    return (
      STATUS_OPTIONS.find(
        (item) => item.value === value
      )?.label || value
    );
  };

  const handleDelete = async (id) => {
    if (
      !window.confirm(
        "Delete this proposal?"
      )
    ) {
      return;
    }

    try {
      await api.delete(`proposals/${id}/`);

      await loadProposals();
    } catch (err) {
      console.error(err);

      setError(
        err.response?.data?.detail ||
          "Failed to delete proposal."
      );
    }
  };

  return (
    <div className="proposals-page">
      <div className="proposals-header">
        <div>
          <h1>Proposals</h1>

          <p>
            Create and manage client proposals.
          </p>
        </div>

        <Link
          to="/proposals/new"
          className="primary-button"
        >
          New Proposal
        </Link>
      </div>

      <div className="proposals-toolbar">
        <div className="form-group">
          <label htmlFor="status">
            Status
          </label>

          <select
            id="status"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value)
            }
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
      </div>

      {error && (
        <div className="proposals-alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="proposals-empty">
          Loading proposals...
        </div>
      ) : proposals.length === 0 ? (
        <div className="proposals-empty">
          No proposals found.
        </div>
      ) : (
        <div className="proposals-table-wrapper">
          <table className="proposals-table">
            <thead>
              <tr>
                <th>Proposal</th>
                <th>Client</th>
                <th>Project</th>
                <th>Issue Date</th>
                <th>Expiry</th>
                <th>Status</th>
                <th>Total</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {proposals.map((proposal) => (
                <tr key={proposal.id}>
                  <td>
                    <Link
                      to={`/proposals/${proposal.id}`}
                      className="proposal-number"
                    >
                      {proposal.proposal_number}
                    </Link>
                  </td>

                  <td>
                    {proposal.client_name}
                  </td>

                  <td>
                    {proposal.project_name ||
                      "No project"}
                  </td>

                  <td>
                    {proposal.issue_date}
                  </td>

                  <td>
                    {proposal.expiry_date ||
                      "Not set"}
                  </td>

                  <td>
                    <span
                      className={`proposal-status status-${proposal.status.toLowerCase()}`}
                    >
                      {getStatusLabel(
                        proposal.status
                      )}
                    </span>
                  </td>

                  <td>
                    ₹
                    {formatCurrency(
                      proposal.total
                    )}
                  </td>

                  <td>
                    <div className="proposal-actions">
                      <Link
                        to={`/proposals/${proposal.id}`}
                        className="secondary-button"
                      >
                        View
                      </Link>

                      <button
                        type="button"
                        className="delete-button"
                        onClick={() =>
                          handleDelete(
                            proposal.id
                          )
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default Proposals;