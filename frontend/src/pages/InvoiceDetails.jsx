import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import "./InvoiceDetails.css";

function InvoiceDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadInvoice = async () => {
    try {
      setLoading(true);
      const response = await api.get(`invoices/${id}/`);
      setInvoice(response.data);
      setError("");
    } catch (err) {
      console.error(err);
      setError("Failed to load invoice.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvoice();
  }, [id]);

  const handleDelete = async () => {
    if (!window.confirm("Delete this invoice?")) {
      return;
    }

    try {
      await api.delete(`invoices/${id}/`);
      navigate("/invoices");
    } catch (err) {
      console.error(err);
      setError("Failed to delete invoice.");
    }
  };

  if (loading) {
    return <div className="invoice-details-page">Loading invoice...</div>;
  }

  if (error || !invoice) {
    return (
      <div className="invoice-details-page">
        <p className="error-message">{error || "Invoice not found."}</p>
        <Link to="/invoices">← Back to invoices</Link>
      </div>
    );
  }

  return (
    <div className="invoice-details-page">
      <div className="invoice-details-header">
        <div>
          <Link to="/invoices" className="back-link">
            ← Back to invoices
          </Link>

          <h1>{invoice.invoice_number}</h1>
          <p>{invoice.client_name}</p>
        </div>

        <div className="invoice-actions">
          <button onClick={handleDelete} className="danger-button">
            Delete
          </button>
        </div>
      </div>

      <div className="invoice-summary-grid">
        <div className="invoice-card">
          <span>Status</span>
          <strong>{invoice.status}</strong>
        </div>

        <div className="invoice-card">
          <span>Issue Date</span>
          <strong>{invoice.issue_date}</strong>
        </div>

        <div className="invoice-card">
          <span>Due Date</span>
          <strong>{invoice.due_date || "Not set"}</strong>
        </div>

        <div className="invoice-card">
          <span>Project</span>
          <strong>{invoice.project_name || "No project"}</strong>
        </div>
      </div>

      <section className="invoice-section">
        <h2>Invoice Items</h2>

        <div className="invoice-items-table">
          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th>Quantity</th>
                <th>Unit Price</th>
                <th>Amount</th>
              </tr>
            </thead>

            <tbody>
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.description}</td>
                  <td>{item.quantity}</td>
                  <td>₹{Number(item.unit_price).toLocaleString()}</td>
                  <td>₹{Number(item.amount).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="invoice-section invoice-totals-section">
        <div className="invoice-totals">
          <div>
            <span>Subtotal</span>
            <strong>₹{Number(invoice.subtotal).toLocaleString()}</strong>
          </div>

          <div>
            <span>Discount</span>
            <strong>₹{Number(invoice.discount).toLocaleString()}</strong>
          </div>

          <div>
            <span>Tax</span>
            <strong>₹{Number(invoice.tax).toLocaleString()}</strong>
          </div>

          <div className="invoice-total">
            <span>Total</span>
            <strong>₹{Number(invoice.total).toLocaleString()}</strong>
          </div>

          <div>
            <span>Amount Paid</span>
            <strong>₹{Number(invoice.amount_paid).toLocaleString()}</strong>
          </div>

          <div className="balance-due">
            <span>Balance Due</span>
            <strong>₹{Number(invoice.balance_due).toLocaleString()}</strong>
          </div>
        </div>
      </section>

      {invoice.notes && (
        <section className="invoice-section">
          <h2>Notes</h2>
          <p>{invoice.notes}</p>
        </section>
      )}

      {invoice.terms && (
        <section className="invoice-section">
          <h2>Terms</h2>
          <p>{invoice.terms}</p>
        </section>
      )}
    </div>
  );
}

export default InvoiceDetails;