import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import "./ClientContracts.css";

function ClientContracts() {
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    const loadContracts = async () => {
      try {
        setError("");
        const response = await api.get("contracts/client/");
        setContracts(response.data.results || response.data);
      } catch (err) {
        console.error("Load client contracts error:", err);
        setError(
          err.response?.data?.detail || "Unable to load your contracts."
        );
      } finally {
        setLoading(false);
      }
    };

    loadContracts();
  }, []);

  const formatCurrency = (value) =>
    Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const downloadPDF = async (contract) => {
    try {
      setDownloadingId(contract.id);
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
      console.error("Download contract PDF error:", err);
      setError("Unable to download this contract PDF.");
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return <div className="client-contracts-page">Loading your contracts...</div>;
  }

  return (
    <div className="client-contracts-page">
      <header className="client-contracts-header">
        <div>
          <h1>My Contracts</h1>
          <p>View your agreements and download contract documents.</p>
        </div>
      </header>

      {error && <div className="client-contracts-error">{error}</div>}

      {contracts.length === 0 ? (
        <div className="client-contracts-empty">
          <h2>No contracts yet</h2>
          <p>Your contracts will appear here when they are available.</p>
        </div>
      ) : (
        <div className="client-contracts-list">
          {contracts.map((contract) => (
            <article className="client-contract-card" key={contract.id}>
              <div className="client-contract-card-top">
                <div>
                  <span className="client-contract-number">
                    {contract.contract_number}
                  </span>
                  <h2>{contract.title}</h2>
                </div>
                <span
                  className={`client-contract-status status-${String(
                    contract.status
                  ).toLowerCase()}`}
                >
                  {contract.status}
                </span>
              </div>

              <div className="client-contract-meta">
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
              </div>

              <div className="client-contract-actions">
                <Link
                  to={`/client-contracts/${contract.id}`}
                  className="secondary-button"
                >
                  View details
                </Link>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => downloadPDF(contract)}
                  disabled={downloadingId === contract.id}
                >
                  {downloadingId === contract.id
                    ? "Downloading..."
                    : "Download PDF"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default ClientContracts;
