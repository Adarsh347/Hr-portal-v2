import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import "./Contracts.css";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "ACTIVE", label: "Active" },
  { value: "COMPLETED", label: "Completed" },
  { value: "TERMINATED", label: "Terminated" },
  { value: "EXPIRED", label: "Expired" },
];

function Contracts() {
  const [contracts, setContracts] = useState([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadContracts = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("contracts/", {
        params: status ? { status } : {},
      });

      const data = response.data;
      setContracts(data.results || data);
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail ||
          "Failed to load contracts."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContracts();
  }, [status]);

  const formatCurrency = (value) =>
    Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const downloadPDF = async (contract) => {
    try {
      const response = await api.get(
        `contracts/${contract.id}/pdf/`,
        { responseType: "blob" }
      );

      const url = window.URL.createObjectURL(
        new Blob([response.data], {
          type: "application/pdf",
        })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `${contract.contract_number}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      setError("Failed to download contract PDF.");
    }
  };

  return (
    <div className="contracts-page">
      <div className="contracts-header">
        <div>
          <h1>Contracts</h1>
          <p>Manage client agreements and contract documents.</p>
        </div>

        <Link to="/contracts/new" className="primary-button">
          New Contract
        </Link>
      </div>

      <div className="contracts-toolbar">
        <div className="form-group">
          <label htmlFor="contract-status">Status</label>
          <select
            id="contract-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="contracts-alert">{error}</div>}

      {loading ? (
        <div className="contracts-empty">Loading contracts...</div>
      ) : contracts.length === 0 ? (
        <div className="contracts-empty">No contracts found.</div>
      ) : (
        <div className="contracts-table-wrapper">
          <table className="contracts-table">
            <thead>
              <tr>
                <th>Contract</th>
                <th>Client</th>
                <th>Project</th>
                <th>Start Date</th>
                <th>End Date</th>
                <th>Status</th>
                <th>Value</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {contracts.map((contract) => (
                <tr key={contract.id}>
                  <td>
                    <Link
                      to={`/contracts/${contract.id}`}
                      className="contract-number"
                    >
                      {contract.contract_number}
                    </Link>
                    <div>{contract.title}</div>
                  </td>
                  <td>{contract.client_name}</td>
                  <td>{contract.project_name || "No project"}</td>
                  <td>{contract.start_date}</td>
                  <td>{contract.end_date || "Not set"}</td>
                  <td>
                    <span
                      className={`contract-status status-${contract.status.toLowerCase()}`}
                    >
                      {contract.status}
                    </span>
                  </td>
                  <td>₹{formatCurrency(contract.value)}</td>
                  <td>
                    <div className="contract-actions">
                      <Link
                        to={`/contracts/${contract.id}`}
                        className="secondary-button"
                      >
                        View
                      </Link>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => downloadPDF(contract)}
                      >
                        Download PDF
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

export default Contracts;
