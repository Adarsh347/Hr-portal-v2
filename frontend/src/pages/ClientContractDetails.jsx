import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import "./ClientContractDetails.css";

function ClientContractDetails() {
  const { id } = useParams();
  const [contract, setContract] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const loadContract = async () => {
      try {
        setError("");
        const response = await api.get(`contracts/client/${id}/`);
        setContract(response.data);
      } catch (err) {
        console.error("Load client contract details error:", err);
        setError(
          err.response?.data?.detail ||
            "Unable to load this contract. It may not be available to your account."
        );
      } finally {
        setLoading(false);
      }
    };

    loadContract();
  }, [id]);

  const formatCurrency = (value) =>
    Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const downloadPDF = async () => {
    if (!contract) return;

    try {
      setDownloading(true);
      setError("");

      const response = await api.get(
        `contracts/client/${contract.id}/pdf/`,
        { responseType: "blob" }
      );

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
      console.error("Download client contract PDF error:", err);
      setError("Unable to download this contract PDF.");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="client-contract-details-page">
        Loading contract details...
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="client-contract-details-page">
        <Link to="/client-contracts" className="client-contract-back">
          ← Back to My Contracts
        </Link>
        <div className="client-contract-details-error">
          {error || "Contract not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="client-contract-details-page">
      <Link to="/client-contracts" className="client-contract-back">
        ← Back to My Contracts
      </Link>

      <header className="client-contract-details-header">
        <div>
          <span className="client-contract-details-number">
            {contract.contract_number}
          </span>
          <h1>{contract.title}</h1>
          <p>Review your contract information and agreement terms.</p>
        </div>

        <span
          className={`client-contract-status status-${String(
            contract.status
          ).toLowerCase()}`}
        >
          {contract.status}
        </span>
      </header>

      {error && (
        <div className="client-contract-details-error">{error}</div>
      )}

      <section className="client-contract-details-card">
        <h2>Contract overview</h2>
        <div className="client-contract-details-grid">
          <div>
            <span>Contract number</span>
            <strong>{contract.contract_number}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong>{contract.status}</strong>
          </div>
          <div>
            <span>Start date</span>
            <strong>{contract.start_date || "Not specified"}</strong>
          </div>
          <div>
            <span>End date</span>
            <strong>{contract.end_date || "No end date"}</strong>
          </div>
          <div>
            <span>Contract value</span>
            <strong>₹{formatCurrency(contract.value)}</strong>
          </div>
          <div>
            <span>Project</span>
            <strong>{contract.project_name || "Not linked"}</strong>
          </div>
          <div>
            <span>Related proposal</span>
            <strong>{contract.proposal_number || "Not linked"}</strong>
          </div>
        </div>
      </section>

      <section className="client-contract-details-card">
        <h2>Terms and conditions</h2>
        {contract.terms ? (
          <p className="client-contract-long-text">{contract.terms}</p>
        ) : (
          <p className="client-contract-muted">
            No terms have been provided for this contract.
          </p>
        )}
      </section>

      {contract.notes && (
        <section className="client-contract-details-card">
          <h2>Additional notes</h2>
          <p className="client-contract-long-text">{contract.notes}</p>
        </section>
      )}

      <div className="client-contract-details-actions">
        <button
          type="button"
          className="primary-button"
          onClick={downloadPDF}
          disabled={downloading}
        >
          {downloading ? "Downloading..." : "Download Contract PDF"}
        </button>
      </div>
    </div>
  );
}

export default ClientContractDetails;
