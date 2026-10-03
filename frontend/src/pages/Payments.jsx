import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../services/api";
import "./Payments.css";

const METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "UPI", label: "UPI" },
  { value: "CARD", label: "Card" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
];

const createEmptyForm = (invoiceId = "") => ({
  invoice: invoiceId,
  payment_date: new Date().toISOString().split("T")[0],
  amount: "",
  method: "BANK_TRANSFER",
  reference: "",
  notes: "",
});

function Payments() {
  const [searchParams] = useSearchParams();
  const invoiceFromUrl = searchParams.get("invoice");

  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);

  const [form, setForm] = useState(
    createEmptyForm(invoiceFromUrl || "")
  );

  const [editingPayment, setEditingPayment] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [paymentsResponse, invoicesResponse] =
        await Promise.all([
          api.get("payments/"),
          api.get("invoices/"),
        ]);

      setPayments(
        paymentsResponse.data.results ||
          paymentsResponse.data
      );

      setInvoices(
        invoicesResponse.data.results ||
          invoicesResponse.data
      );
    } catch (err) {
      console.error(err);

      setError(
        err.response?.data?.detail ||
          "Failed to load payments."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!editingPayment && invoiceFromUrl) {
      setForm((current) => ({
        ...current,
        invoice: invoiceFromUrl,
      }));
    }
  }, [invoiceFromUrl, editingPayment]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const payload = {
        invoice: Number(form.invoice),
        payment_date: form.payment_date,
        amount: form.amount,
        method: form.method,
        reference: form.reference,
        notes: form.notes,
      };

      if (editingPayment) {
        await api.put(
          `payments/${editingPayment.id}/`,
          payload
        );

        setMessage(
          "Payment updated successfully."
        );
      } else {
        await api.post("payments/", payload);

        setMessage(
          "Payment recorded successfully."
        );
      }

      setEditingPayment(null);

      setForm(
        createEmptyForm(invoiceFromUrl || "")
      );

      await loadData();
    } catch (err) {
      console.error(err);

      const data = err.response?.data;

      if (data && typeof data === "object") {
        const firstError = Object.values(data).flat()[0];

        setError(
          firstError ||
            "Failed to save payment."
        );
      } else {
        setError("Failed to save payment.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (payment) => {
    setError("");
    setMessage("");

    setEditingPayment(payment);

    setForm({
      invoice: String(payment.invoice),
      payment_date: payment.payment_date,
      amount: payment.amount,
      method: payment.method,
      reference: payment.reference || "",
      notes: payment.notes || "",
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const handleCancelEdit = () => {
    setEditingPayment(null);

    setForm(
      createEmptyForm(invoiceFromUrl || "")
    );

    setError("");
    setMessage("");
  };

  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      "Delete this payment? The invoice balance will be recalculated."
    );

    if (!confirmed) {
      return;
    }

    try {
      setError("");
      setMessage("");

      await api.delete(`payments/${id}/`);

      if (editingPayment?.id === id) {
        setEditingPayment(null);

        setForm(
          createEmptyForm(invoiceFromUrl || "")
        );
      }

      setMessage(
        "Payment deleted successfully."
      );

      await loadData();
    } catch (err) {
      console.error(err);

      setError(
        err.response?.data?.detail ||
          "Failed to delete payment."
      );
    }
  };

  const getMethodLabel = (method) => {
    return (
      METHODS.find(
        (item) => item.value === method
      )?.label || method
    );
  };

  const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString(
      "en-IN",
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    );
  };

  return (
    <div className="payments-page">
      {/* Header */}
      <div className="payments-header">
        <div>
          <h1>Payments</h1>

          <p>
            Record and manage invoice payments.
          </p>
        </div>
      </div>

      {/* Alerts */}
      {message && (
        <div className="payments-alert success">
          {message}
        </div>
      )}

      {error && (
        <div className="payments-alert error">
          {error}
        </div>
      )}

      <div className="payments-grid">
        {/* Payment Form */}
        <section className="payment-form-card">
          <div className="section-heading">
            <div>
              <h2>
                {editingPayment
                  ? "Edit Payment"
                  : "Record Payment"}
              </h2>

              {editingPayment && (
                <p>
                  Editing payment #
                  {editingPayment.id}
                </p>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            {/* Invoice */}
            <div className="form-group">
              <label htmlFor="invoice">
                Invoice
              </label>

              <select
                id="invoice"
                name="invoice"
                value={form.invoice}
                onChange={handleChange}
                required
                disabled={Boolean(editingPayment)}
              >
                <option value="">
                  Select invoice
                </option>

                {invoices.map((invoice) => (
                  <option
                    key={invoice.id}
                    value={invoice.id}
                  >
                    {invoice.invoice_number} •
                    Balance ₹
                    {formatCurrency(
                      invoice.balance_due
                    )}
                  </option>
                ))}
              </select>

              {editingPayment && (
                <small>
                  Invoice cannot be changed while
                  editing a payment.
                </small>
              )}
            </div>

            {/* Date + Amount */}
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="payment_date">
                  Payment Date
                </label>

                <input
                  id="payment_date"
                  type="date"
                  name="payment_date"
                  value={form.payment_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="amount">
                  Amount
                </label>

                <input
                  id="amount"
                  type="number"
                  name="amount"
                  value={form.amount}
                  onChange={handleChange}
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  required
                />
              </div>
            </div>

            {/* Method */}
            <div className="form-group">
              <label htmlFor="method">
                Payment Method
              </label>

              <select
                id="method"
                name="method"
                value={form.method}
                onChange={handleChange}
              >
                {METHODS.map((method) => (
                  <option
                    key={method.value}
                    value={method.value}
                  >
                    {method.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Reference */}
            <div className="form-group">
              <label htmlFor="reference">
                Reference
              </label>

              <input
                id="reference"
                type="text"
                name="reference"
                value={form.reference}
                onChange={handleChange}
                placeholder="Transaction/reference number"
              />
            </div>

            {/* Notes */}
            <div className="form-group">
              <label htmlFor="notes">
                Notes
              </label>

              <textarea
                id="notes"
                name="notes"
                value={form.notes}
                onChange={handleChange}
                rows="4"
                placeholder="Payment notes"
              />
            </div>

            {/* Buttons */}
            <div className="form-actions">
              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving
                  ? editingPayment
                    ? "Updating..."
                    : "Recording..."
                  : editingPayment
                    ? "Update Payment"
                    : "Record Payment"}
              </button>

              {editingPayment && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleCancelEdit}
                  disabled={saving}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Payment History */}
        <section className="payments-list-card">
          <div className="section-heading">
            <div>
              <h2>Payment History</h2>

              <p>
                {payments.length} payment
                {payments.length === 1
                  ? ""
                  : "s"}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="payments-empty">
              Loading payments...
            </div>
          ) : payments.length === 0 ? (
            <div className="payments-empty">
              No payments recorded yet.
            </div>
          ) : (
            <div className="payments-table-wrapper">
              <table className="payments-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Reference</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>
                        <Link
                          to={`/invoices/${payment.invoice}`}
                        >
                          {payment.invoice_number}
                        </Link>
                      </td>

                      <td>
                        {payment.payment_date}
                      </td>

                      <td>
                        ₹
                        {formatCurrency(
                          payment.amount
                        )}
                      </td>

                      <td>
                        {getMethodLabel(
                          payment.method
                        )}
                      </td>

                      <td>
                        {payment.reference || "-"}
                      </td>

                      <td>
                        <div className="payment-actions">
                          <button
                            type="button"
                            className="edit-button"
                            onClick={() =>
                              handleEdit(payment)
                            }
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="delete-button"
                            onClick={() =>
                              handleDelete(
                                payment.id
                              )
                            }
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default Payments;