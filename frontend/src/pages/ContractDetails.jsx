import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import "./ContractDetails.css";

const STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "ACTIVE", label: "Active" },
  { value: "COMPLETED", label: "Completed" },
  { value: "TERMINATED", label: "Terminated" },
  { value: "EXPIRED", label: "Expired" },
];

function ContractDetails() {
  const { id } = useParams();
  const [contract, setContract] = useState(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadContract = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await api.get(`contracts/${id}/`);
      setContract(response.data);
      setStatus(response.data.status);
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail || "Failed to load contract."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContract();
  }, [id]);

  const formatCurrency = (value) =>
    Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const handleStatusChange = async (event) => {
    const newStatus = event.target.value;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.patch(`contracts/${id}/`, {
        status: newStatus,
      });

      setContract(response.data);
      setStatus(response.data.status);
      setSuccess("Contract status updated successfully.");
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail ||
          "Failed to update contract status."
      );
    } finally {
      setSaving(false);
    }
  };

  const downloadPDF = async () => {
    try {
      setDownloading(true);
      setError("");

      const response = await api.get(`contracts/${id}/pdf/`, {
        responseType: "blob",
      });

      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" })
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
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="contract-details-page">
        <div className="contract-details-message">Loading contract...</div>
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="contract-details-page">
        <div className="contract-details-alert">
          {error || "Contract not found."}
        </div>
        <Link to="/contracts" className="secondary-button">
          Back to Contracts
        </Link>
      </div>
    );
  }

  return (
    <div className="contract-details-page">
      <div className="contract-details-header">
        <div>
          <Link to="/contracts" className="back-link">
            ← Back to Contracts
          </Link>
          <h1>{contract.contract_number}</h1>
          <p>{contract.title}</p>
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={downloadPDF}
          disabled={downloading}
        >
          {downloading ? "Preparing PDF..." : "Download PDF"}
        </button>
      </div>

      {error && <div className="contract-details-alert">{error}</div>}
      {success && (
        <div className="contract-details-success">{success}</div>
      )}

      <div className="contract-details-grid">
        <section className="contract-card">
          <h2>Contract Information</h2>

          <div className="contract-info-grid">
            <div className="contract-info-item">
              <span>Status</span>
              <select
                value={status}
                onChange={handleStatusChange}
                disabled={saving}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="contract-info-item">
              <span>Contract Number</span>
              <strong>{contract.contract_number}</strong>
            </div>

            <div className="contract-info-item">
              <span>Start Date</span>
              <strong>{contract.start_date}</strong>
            </div>

            <div className="contract-info-item">
              <span>End Date</span>
              <strong>{contract.end_date || "Not set"}</strong>
            </div>

            <div className="contract-info-item">
              <span>Contract Value</span>
              <strong>₹{formatCurrency(contract.value)}</strong>
            </div>

            <div className="contract-info-item">
              <span>Created</span>
              <strong>
                {contract.created_at
                  ? new Date(contract.created_at).toLocaleDateString("en-IN")
                  : "Not available"}
              </strong>
            </div>
          </div>
        </section>

        <section className="contract-card">
          <h2>Client & Project</h2>
          <div className="contract-info-grid">
            <div className="contract-info-item">
              <span>Client</span>
              <strong>{contract.client_name}</strong>
            </div>
            <div className="contract-info-item">
              <span>Project</span>
              <strong>{contract.project_name || "No project"}</strong>
            </div>
            <div className="contract-info-item">
              <span>Proposal</span>
              <strong>{contract.proposal_number || "No proposal"}</strong>
            </div>
          </div>
        </section>

        <section className="contract-card contract-card-wide">
          <h2>Terms and Conditions</h2>
          <p className="contract-long-text">
            {contract.terms || "No terms have been added."}
          </p>
        </section>

        <section className="contract-card contract-card-wide">
          <h2>Internal Notes</h2>
          <p className="contract-long-text">
            {contract.notes || "No notes have been added."}
          </p>
        </section>
      </div>
    </div>
  );
}

export default ContractDetails;
