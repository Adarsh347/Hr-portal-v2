import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import { downloadBlobResponse } from "../services/download";

function ClientInvoiceDetails() {
  const { id } = useParams();

  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    const loadInvoice = async () => {
      try {
        const response = await api.get(`invoices/client/${id}/`);
        setInvoice(response.data);
      } catch (err) {
        console.error("Client invoice detail error:", err);
        setError(
          err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to load invoice."
        );
      } finally {
        setLoading(false);
      }
    };

    loadInvoice();
  }, [id]);

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setPdfError("");
    try {
      const response = await api.get(`invoices/client/${id}/pdf/`, {
        responseType: "blob",
      });
      downloadBlobResponse(response, `invoice-${invoice.invoice_number}.pdf`);
    } catch (err) {
      console.error("Client invoice PDF download error:", err);
      setPdfError("Unable to download invoice PDF. Please try again.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (loading) {
    return <div style={{ padding: "24px" }}>Loading invoice...</div>;
  }

  if (error) {
    return (
      <div style={{ padding: "24px", color: "crimson" }}>
        {error}
      </div>
    );
  }

  if (!invoice) {
    return (
      <div style={{ padding: "24px" }}>
        Invoice not found.
      </div>
    );
  }

  return (
    <div style={{ padding: "24px" }}>
      <div style={{ marginBottom: "20px" }}>
        <Link to="/client-invoices">← Back to Invoices</Link>
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={downloadingPdf}
          style={{ marginLeft: "16px" }}
        >
          {downloadingPdf ? "Preparing PDF..." : "Download PDF"}
        </button>
      </div>

      {pdfError && <p style={{ color: "crimson" }}>{pdfError}</p>}

      <div
        style={{
          padding: "24px",
          border: "1px solid #ddd",
          borderRadius: "10px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "20px",
          }}
        >
          <div>
            <h1>{invoice.invoice_number}</h1>

            <p>
              <strong>Status:</strong> {invoice.status}
            </p>

            {invoice.project_name && (
              <p>
                <strong>Project:</strong> {invoice.project_name}
              </p>
            )}

            {invoice.estimate_number && (
              <p>
                <strong>Estimate:</strong> {invoice.estimate_number}
              </p>
            )}
          </div>

          <div style={{ textAlign: "right" }}>
            <p>Issue Date: {invoice.issue_date}</p>

            {invoice.due_date && (
              <p>Due Date: {invoice.due_date}</p>
            )}
          </div>
        </div>

        <hr style={{ margin: "24px 0" }} />

        <h2>Invoice Items</h2>

        {invoice.items?.length === 0 ? (
          <p>No invoice items.</p>
        ) : (
          <div style={{ marginTop: "15px" }}>
            {invoice.items.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 100px 150px 150px",
                  gap: "15px",
                  padding: "12px 0",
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
                  Unit: ₹{item.unit_price}
                </div>

                <div>
                  Amount: ₹{item.amount}
                </div>
              </div>
            ))}
          </div>
        )}

        <div
          style={{
            marginTop: "30px",
            marginLeft: "auto",
            maxWidth: "350px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 0",
            }}
          >
            <span>Subtotal</span>
            <strong>₹{invoice.subtotal}</strong>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 0",
            }}
          >
            <span>Discount</span>
            <strong>₹{invoice.discount}</strong>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 0",
            }}
          >
            <span>Tax</span>
            <strong>₹{invoice.tax}</strong>
          </div>

          <hr />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "10px 0",
              fontSize: "20px",
            }}
          >
            <strong>Total</strong>
            <strong>₹{invoice.total}</strong>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 0",
            }}
          >
            <span>Amount Paid</span>
            <strong>₹{invoice.amount_paid}</strong>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 0",
            }}
          >
            <span>Balance Due</span>
            <strong>₹{invoice.balance_due}</strong>
          </div>
        </div>

        {invoice.notes && (
          <div style={{ marginTop: "30px" }}>
            <h2>Notes</h2>
            <p>{invoice.notes}</p>
          </div>
        )}

        {invoice.terms && (
          <div style={{ marginTop: "20px" }}>
            <h2>Terms & Conditions</h2>
            <p>{invoice.terms}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default ClientInvoiceDetails;
