import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import api from "../services/api";
import "./ClientEstimateRequests.css";

function ClientEstimates() {
  const [estimates, setEstimates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadEstimates = async () => {
      try {
        const response = await api.get("estimates/client/");
        setEstimates(response.data || []);
      } catch (err) {
        console.error("Client estimates error:", err);
        setError(
          err.response?.data?.message ||
            "Unable to load your estimates."
        );
      } finally {
        setLoading(false);
      }
    };

    loadEstimates();
  }, []);

  if (loading) {
    return <div style={{ padding: "24px" }}>Loading estimates...</div>;
  }

  if (error) {
    return (
      <div style={{ padding: "24px", color: "crimson" }}>
        {error}
      </div>
    );
  }

  return (
    <div style={{ padding: "24px" }}>
      <div className="client-estimate-list-header">
        <div>
          <h1>My Estimates</h1>
          <p style={{ color: "#666", marginTop: "8px" }}>
            View estimates prepared for your account.
          </p>
        </div>
        <Link className="client-estimate-cta" to="/client-estimate-requests">
          Request an Estimate
        </Link>
      </div>

      {estimates.length === 0 ? (
        <div
          style={{
            marginTop: "30px",
            padding: "40px",
            border: "1px solid #ddd",
            borderRadius: "12px",
            textAlign: "center",
          }}
        >
          <FileText size={26} strokeWidth={1.6} aria-hidden="true" />

          <h2>No estimates yet</h2>

          <p style={{ color: "#666" }}>
            Estimates prepared for you will appear here.
          </p>
        </div>
      ) : (
        <div
          style={{
            marginTop: "25px",
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "20px",
          }}
        >
          {estimates.map((estimate) => (
            <div
              key={estimate.id}
              style={{
                padding: "22px",
                border: "1px solid #ddd",
                borderRadius: "12px",
                background: "#fff",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <h2>{estimate.estimate_number}</h2>

                <span
                  style={{
                    padding: "5px 10px",
                    borderRadius: "20px",
                    background: "var(--color-accent-soft)",
                    color: "var(--color-accent)",
                    fontSize: "13px",
                    fontWeight: "600",
                  }}
                >
                  {estimate.status}
                </span>
              </div>

              {estimate.project_name && (
                <p style={{ color: "#666", marginTop: "8px" }}>
                  Project: {estimate.project_name}
                </p>
              )}

              <div style={{ marginTop: "18px" }}>
                <p>
                  <strong>Issue Date:</strong>{" "}
                  {estimate.issue_date}
                </p>

                <p>
                  <strong>Expiry Date:</strong>{" "}
                  {estimate.expiry_date || "Not specified"}
                </p>

                <p>
                  <strong>Total:</strong> ₹{estimate.total}
                </p>
              </div>

              <Link
                to={`/client-estimates/${estimate.id}`}
                style={{
                  display: "inline-block",
                  marginTop: "15px",
                  textDecoration: "none",
                }}
              >
                View Estimate →
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ClientEstimates;
