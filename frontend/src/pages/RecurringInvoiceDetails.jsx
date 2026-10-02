import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import "./RecurringInvoiceDetails.css";

function RecurringInvoiceDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadInvoice = async () => {
    try {
      setLoading(true);
      const response = await api.get(`invoices/recurring/${id}/`);
      setInvoice(response.data);
    } catch (err) {
      setError(
        err.response?.data?.detail || "Failed to load recurring invoice."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvoice();
  }, [id]);

  const toggleActive = async () => {
    try {
      const response = await api.patch(`invoices/recurring/${id}/`, {
        is_active: !invoice.is_active,
      });
      setInvoice(response.data);
    } catch (err) {
      alert(
        err.response?.data?.detail ||
          "Failed to update recurring invoice status."
      );
    }
  };

  const generateInvoice = async () => {
    if (!window.confirm("Generate the next invoice from this schedule?")) {
      return;
    }

    try {
      const response = await api.post(
        `invoices/recurring/${id}/generate/`
      );

      alert(
        `Invoice ${response.data.invoice_number} generated successfully.`
      );

      loadInvoice();
    } catch (err) {
      alert(
        err.response?.data?.detail ||
          "Failed to generate invoice."
      );
    }
  };

  const deleteInvoice = async () => {
    if (!window.confirm("Delete this recurring invoice?")) {
      return;
    }

    try {
      await api.delete(`invoices/recurring/${id}/`);
      navigate("/invoices/recurring");
    } catch (err) {
      alert(
        err.response?.data?.detail ||
          "Failed to delete recurring invoice."
      );
    }
  };

  if (loading) {
    return <div className="recurring-details-page">Loading...</div>;
  }

  if (error) {
    return (
      <div className="recurring-details-page">
        <p className="error-message">{error}</p>
        <Link to="/invoices/recurring">← Back to Recurring Invoices</Link>
      </div>
    );
  }

  if (!invoice) {
    return null;
  }

  const subtotal = invoice.items.reduce(
    (sum, item) =>
      sum + Number(item.quantity) * Number(item.unit_price),
    0
  );

  const taxableAmount = Math.max(
    subtotal - Number(invoice.discount),
    0
  );

  const total = taxableAmount + Number(invoice.tax);

  return (
    <div className="recurring-details-page">
      <div className="page-header">
        <div>
          <Link to="/invoices/recurring" className="back-link">
            ← Recurring Invoices
          </Link>

          <h1>{invoice.name}</h1>
          <p>Recurring invoice schedule details</p>
        </div>

        <div className="header-actions">
          <button
            className="secondary-button"
            onClick={toggleActive}
          >
            {invoice.is_active ? "Deactivate" : "Activate"}
          </button>

          {invoice.is_active && (
            <button
              className="primary-button"
              onClick={generateInvoice}
            >
              Generate Invoice
            </button>
          )}

          <button
            className="danger-button"
            onClick={deleteInvoice}
          >
            Delete
          </button>
        </div>
      </div>

      <div className="details-grid">
        <section className="details-card">
          <div className="card-header">
            <h2>Schedule</h2>

            <span
              className={`status-badge ${
                invoice.is_active ? "active" : "inactive"
              }`}
            >
              {invoice.is_active ? "Active" : "Inactive"}
            </span>
          </div>

          <div className="info-grid">
            <div>
              <span>Client</span>
              <strong>{invoice.client_name}</strong>
            </div>

            <div>
              <span>Project</span>
              <strong>{invoice.project_name || "No project"}</strong>
            </div>

            <div>
              <span>Estimate</span>
              <strong>
                {invoice.estimate_number || "No estimate"}
              </strong>
            </div>

            <div>
              <span>Frequency</span>
              <strong>{invoice.frequency}</strong>
            </div>

            <div>
              <span>Start Date</span>
              <strong>{invoice.start_date}</strong>
            </div>

            <div>
              <span>End Date</span>
              <strong>{invoice.end_date || "No end date"}</strong>
            </div>

            <div>
              <span>Next Invoice</span>
              <strong>{invoice.next_invoice_date}</strong>
            </div>

            <div>
              <span>Payment Terms</span>
              <strong>{invoice.due_days} days</strong>
            </div>
          </div>
        </section>

        <section className="details-card">
          <h2>Amounts</h2>

          <div className="amount-row">
            <span>Subtotal</span>
            <strong>₹{subtotal.toFixed(2)}</strong>
          </div>

          <div className="amount-row">
            <span>Discount</span>
            <strong>
              ₹{Number(invoice.discount).toFixed(2)}
            </strong>
          </div>

          <div className="amount-row">
            <span>Tax</span>
            <strong>
              ₹{Number(invoice.tax).toFixed(2)}
            </strong>
          </div>

          <div className="amount-row total-row">
            <span>Estimated Invoice Total</span>
            <strong>₹{total.toFixed(2)}</strong>
          </div>
        </section>
      </div>

      <section className="details-card">
        <h2>Invoice Items</h2>

        <div className="items-table-wrapper">
          <table className="items-table">
            <thead>
              <tr>
                <th>Description</th>
                <th>Quantity</th>
                <th>Unit Price</th>
                <th>Amount</th>
              </tr>
            </thead>

            <tbody>
              {invoice.items.map((item) => {
                const amount =
                  Number(item.quantity) *
                  Number(item.unit_price);

                return (
                  <tr key={item.id}>
                    <td>{item.description}</td>
                    <td>{item.quantity}</td>
                    <td>₹{Number(item.unit_price).toFixed(2)}</td>
                    <td>₹{amount.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {(invoice.notes || invoice.terms) && (
        <div className="details-grid">
          {invoice.notes && (
            <section className="details-card">
              <h2>Notes</h2>
              <p className="long-text">{invoice.notes}</p>
            </section>
          )}

          {invoice.terms && (
            <section className="details-card">
              <h2>Terms</h2>
              <p className="long-text">{invoice.terms}</p>
            </section>
          )}
        </div>
      )}

      <section className="details-card">
        <h2>Generated Invoices</h2>

        <p className="muted-text">
          Generated invoices can be viewed from the main Invoices
          section.
        </p>

        <Link to="/invoices" className="secondary-link">
          View Invoices →
        </Link>
      </section>
    </div>
  );
}

export default RecurringInvoiceDetails;