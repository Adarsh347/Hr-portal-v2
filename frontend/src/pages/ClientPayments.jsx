import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

function ClientPayments() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadPayments = async () => {
      try {
        const response = await api.get("payments/client/");
        setPayments(response.data);
      } catch (err) {
        console.error("Client payments error:", err);
        setError(
          err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to load payments."
        );
      } finally {
        setLoading(false);
      }
    };

    loadPayments();
  }, []);

  if (loading) {
    return <div style={{ padding: "24px" }}>Loading payments...</div>;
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
      <h1>My Payments</h1>

      {payments.length === 0 ? (
        <p style={{ marginTop: "20px" }}>
          No payments recorded yet.
        </p>
      ) : (
        <div style={{ marginTop: "20px" }}>
          {payments.map((payment) => (
            <div
              key={payment.id}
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
                  alignItems: "flex-start",
                  gap: "20px",
                }}
              >
                <div>
                  <h3>{payment.invoice_number}</h3>

                  {payment.project_name && (
                    <p>Project: {payment.project_name}</p>
                  )}

                  <p>
                    Payment Date: {payment.payment_date}
                  </p>

                  <p>
                    Method: {payment.method}
                  </p>

                  {payment.reference && (
                    <p>
                      Reference: {payment.reference}
                    </p>
                  )}
                </div>

                <div style={{ textAlign: "right" }}>
                  <p>Amount</p>
                  <h2>₹{payment.amount}</h2>

                  <Link to={`/client-invoices/${payment.invoice}`}>
                    View Invoice
                  </Link>
                </div>
              </div>

              {payment.notes && (
                <p style={{ marginTop: "15px" }}>
                  <strong>Notes:</strong> {payment.notes}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ClientPayments;