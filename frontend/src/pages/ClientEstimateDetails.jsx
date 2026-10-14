import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import { downloadBlobResponse, getPdfDownloadError } from "../services/download";

function ClientEstimateDetails() {
  const { id } = useParams();
  const [estimate, setEstimate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState(false);
  const [acting, setActing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");

  const loadEstimate = async () => {
    const response = await api.get(`estimates/client/${id}/`);
    setEstimate(response.data);
  };

  useEffect(() => {
    const load = async () => {
      try {
        await loadEstimate();
      } catch (err) {
        console.error("Client estimate details error:", err);

        setError(
          err.response?.data?.detail ||
            err.response?.data?.message ||
            "Unable to load estimate."
        );
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [id]);

  const handleDecision = async (decision) => {
    setActing(true);
    setActionMessage("");
    setActionError(false);
    try {
      const response = await api.post(`estimates/client/${id}/${decision}/`);
      setEstimate(response.data);
      await loadEstimate();
      setActionMessage(
        decision === "accept"
          ? "Estimate accepted successfully."
          : "Estimate declined successfully."
      );
    } catch (err) {
      setActionError(true);
      setActionMessage(
        err.response?.data?.status?.[0] ||
          err.response?.data?.detail ||
          `Unable to ${decision} this estimate.`
      );
    } finally {
      setActing(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setPdfError("");
    try {
      const response = await api.get(`estimates/client/${id}/pdf/`, {
        responseType: "blob",
      });
      downloadBlobResponse(
        response,
        `estimate-${estimate.estimate_number}.pdf`
      );
    } catch (err) {
      console.error("Client Estimate PDF download failed:", err);
      setPdfError(getPdfDownloadError(err.response?.status));
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (loading) {
    return <div style={{ padding: "24px" }}>Loading estimate...</div>;
  }

  if (error) {
    return (
      <div style={{ padding: "24px" }}>
        <p style={{ color: "crimson" }}>{error}</p>
        <Link to="/client-estimates">
          ← Back to My Estimates
        </Link>
      </div>
    );
  }

  return (
    <div style={{ padding: "24px" }}>
      <Link
        to="/client-estimates"
        style={{
          textDecoration: "none",
          display: "inline-block",
          marginBottom: "20px",
        }}
      >
        ← Back to My Estimates
      </Link>

      <div
        style={{
          background: "#fff",
          border: "1px solid #ddd",
          borderRadius: "12px",
          padding: "28px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "15px",
          }}
        >
          <div>
            <h1>{estimate.estimate_number}</h1>

            {estimate.project_name && (
              <p style={{ color: "#666", marginTop: "6px" }}>
                Project: {estimate.project_name}
              </p>
            )}
          </div>

          <span
            style={{
              padding: "7px 14px",
              borderRadius: "20px",
              background: "var(--color-accent-soft)",
              color: "var(--color-accent)",
              fontWeight: "600",
            }}
          >
            {estimate.status}
          </span>
        </div>

        {actionMessage && (
          <p
            role={actionError ? "alert" : "status"}
            style={{ color: actionError ? "crimson" : "var(--color-accent)", marginTop: "16px" }}
          >
            {actionMessage}
          </p>
        )}

        <div style={{ marginTop: "18px" }}>
          <button onClick={handleDownloadPdf} disabled={downloadingPdf}>
            {downloadingPdf ? "Preparing PDF..." : "Download PDF"}
          </button>
          {pdfError && (
            <p role="alert" style={{ color: "crimson", marginTop: "10px" }}>
              {pdfError}
            </p>
          )}
        </div>

        {estimate.status === "SENT" && (
          <div style={{ display: "flex", gap: "12px", marginTop: "18px" }}>
            <button disabled={acting} onClick={() => handleDecision("accept")}>
              {acting ? "Updating..." : "Accept Estimate"}
            </button>
            <button disabled={acting} onClick={() => handleDecision("decline")}>
              {acting ? "Updating..." : "Decline Estimate"}
            </button>
          </div>
        )}

        <hr
          style={{
            margin: "24px 0",
            border: 0,
            borderTop: "1px solid #eee",
          }}
        />

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "20px",
          }}
        >
          <div>
            <strong>Issue Date</strong>
            <p>{estimate.issue_date}</p>
          </div>

          <div>
            <strong>Expiry Date</strong>
            <p>{estimate.expiry_date || "Not specified"}</p>
          </div>

          <div>
            <strong>Subtotal</strong>
            <p>₹{estimate.subtotal}</p>
          </div>

          <div>
            <strong>Discount</strong>
            <p>₹{estimate.discount}</p>
          </div>

          <div>
            <strong>Tax</strong>
            <p>₹{estimate.tax}</p>
          </div>

          <div>
            <strong>Total</strong>
            <p style={{ fontSize: "20px", fontWeight: "700" }}>
              ₹{estimate.total}
            </p>
          </div>
        </div>

        <div style={{ marginTop: "30px" }}>
          <h2>Estimate Items</h2>

          <div
            style={{
              marginTop: "15px",
              border: "1px solid #eee",
              borderRadius: "8px",
              overflow: "hidden",
            }}
          >
            {estimate.items?.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "1fr 100px 140px 140px",
                  gap: "15px",
                  padding: "15px",
                  borderBottom: "1px solid #eee",
                }}
              >
                <div>
                  <strong>{item.description}</strong>
                </div>

                <div>
                  Qty: {item.quantity}
                </div>

                <div>
                  ₹{item.unit_price}
                </div>

                <div style={{ fontWeight: "600" }}>
                  ₹{item.amount}
                </div>
              </div>
            ))}
          </div>
        </div>

        {estimate.notes && (
          <div style={{ marginTop: "30px" }}>
            <h2>Notes</h2>
            <p style={{ color: "#555", lineHeight: "1.6" }}>
              {estimate.notes}
            </p>
          </div>
        )}

        {estimate.terms && (
          <div style={{ marginTop: "25px" }}>
            <h2>Terms & Conditions</h2>
            <p style={{ color: "#555", lineHeight: "1.6" }}>
              {estimate.terms}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default ClientEstimateDetails;
