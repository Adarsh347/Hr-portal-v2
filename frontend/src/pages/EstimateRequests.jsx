import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import "./EstimateRequests.css";

const statusLabels = {
  PENDING: "Pending",
  IN_REVIEW: "In Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PROJECT_CREATED: "Project Created",
};

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN");
}

function EstimateRequests() {
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadRequests() {
      try {
        const response = await api.get("estimates/requests/");
        setRequests(response.data || []);
      } catch (err) {
        setError(
          err.response?.data?.detail ||
            err.response?.data?.message ||
            "Unable to load estimate requests."
        );
      } finally {
        setLoading(false);
      }
    }

    loadRequests();
  }, []);

  const filteredRequests = useMemo(() => {
    if (statusFilter === "ALL") return requests;
    return requests.filter((request) => request.status === statusFilter);
  }, [requests, statusFilter]);

  return (
    <div className="estimate-requests-page">
      <header className="estimate-requests-header">
        <div>
          <h1>Estimate Requests</h1>
          <p>Review client requests and move approved work into projects.</p>
        </div>
        <label className="request-filter-field">
          <span>Filter by status</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="ALL">All statuses</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option value={value} key={value}>{label}</option>
            ))}
          </select>
        </label>
      </header>

      {error && <div className="staff-request-alert" role="alert">{error}</div>}

      <section className="estimate-request-table-panel">
        <div className="estimate-request-table-heading">
          <h2>Request queue</h2>
          <span>{filteredRequests.length} {filteredRequests.length === 1 ? "request" : "requests"}</span>
        </div>

        {loading ? (
          <p className="staff-request-muted">Loading estimate requests…</p>
        ) : filteredRequests.length === 0 ? (
          <div className="staff-request-empty">
            <h3>No requests found</h3>
            <p>New client estimate requests will appear here.</p>
          </div>
        ) : (
          <div className="estimate-request-table-scroll">
            <table className="estimate-request-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Client</th>
                  <th>Requested project</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Requested budget</th>
                  <th><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((request) => (
                  <tr key={request.id}>
                    <td>#{request.id}</td>
                    <td>{request.client_name || "Client"}</td>
                    <td className="estimate-request-project-name">{request.requested_project_name}</td>
                    <td>{formatDate(request.created_at)}</td>
                    <td>
                      <span className={`request-status request-status-${request.status.toLowerCase()}`}>
                        {statusLabels[request.status] || request.status}
                      </span>
                    </td>
                    <td>{request.requested_budget ? `₹${request.requested_budget}` : "Not specified"}</td>
                    <td>
                      <Link className="estimate-request-view-link" to={`/estimate-requests/${request.id}`}>
                        Review
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default EstimateRequests;
