import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

function ClientInvoices() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadInvoices = async () => {
      try {
        const response = await api.get("invoices/client/");
        setInvoices(response.data);
      } catch (err) {
        console.error("Client invoices error:", err);
        setError(
          err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to load invoices."
        );
      } finally {
        setLoading(false);
      }
    };

    loadInvoices();
  }, []);

  if (loading) {
    return <div style={{ padding: "24px" }}>Loading invoices...</div>;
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
      <h1>My Invoices</h1>

      {invoices.length === 0 ? (
        <p style={{ marginTop: "20px" }}>No invoices available.</p>
      ) : (
        <div style={{ marginTop: "20px" }}>
          {invoices.map((invoice) => (
            <div
              key={invoice.id}
              style={{
                padding: "20px",
                marginBottom: "15px",
                border: "1px solid #ddd",
                borderRadius: "10px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "20px",
                }}
              >
                <div>
                  <h3>{invoice.invoice_number}</h3>

                  {invoice.project_name && (
                    <p>Project: {invoice.project_name}</p>
                  )}

                  {invoice.estimate_number && (
                    <p>Estimate: {invoice.estimate_number}</p>
                  )}

                  <p>Status: {invoice.status}</p>

                  <p>
                    Issue Date: {invoice.issue_date}
                  </p>

                  {invoice.due_date && (
                    <p>Due Date: {invoice.due_date}</p>
                  )}
                </div>

                <div style={{ textAlign: "right" }}>
                  <p>
                    <strong>Total</strong>
                  </p>
                  <h2>₹{invoice.total}</h2>

                  <p>
                    Balance: ₹{invoice.balance_due}
                  </p>

                  <Link to={`/client-invoices/${invoice.id}`}>
                    View Invoice
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ClientInvoices;