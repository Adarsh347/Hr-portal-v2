import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { downloadBlobResponse } from "../services/download";
import "./InvoiceDetails.css";

function InvoiceDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [invoice, setInvoice] = useState(null);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const loadInvoice = async () => {
    try {
      setLoading(true);
      setError("");

      const [invoiceResponse, paymentsResponse] = await Promise.all([
        api.get(`invoices/${id}/`),
        api.get(`payments/?invoice=${id}`),
      ]);

      setInvoice(invoiceResponse.data);

      setPayments(
        paymentsResponse.data.results || paymentsResponse.data
      );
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

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setPdfError("");
    try {
      const response = await api.get(`invoices/${id}/pdf/`, {
        responseType: "blob",
      });
      downloadBlobResponse(response, `invoice-${invoice.invoice_number}.pdf`);
    } catch (err) {
      console.error("Invoice PDF download error:", err);
      setPdfError("Unable to download invoice PDF. Please try again.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const getPaymentMethodLabel = (method) => {
    const methods = {
      CASH: "Cash",
      BANK_TRANSFER: "Bank Transfer",
      UPI: "UPI",
      CARD: "Card",
      CHEQUE: "Cheque",
      OTHER: "Other",
    };

    return methods[method] || method;
  };

  if (loading) {
    return (
      <div className="invoice-details-page">
        Loading invoice...
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="invoice-details-page">
        <p className="error-message">
          {error || "Invoice not found."}
        </p>

        <Link to="/invoices">
          ← Back to invoices
        </Link>
      </div>
    );
  }

  return (
    <div className="invoice-details-page">
      {/* Header */}
      <div className="invoice-details-header">
        <div>
          <Link
            to="/invoices"
            className="back-link"
          >
            ← Back to invoices
          </Link>

          <h1>{invoice.invoice_number}</h1>

          <p>{invoice.client_name}</p>
        </div>

        <div className="invoice-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
          >
            {downloadingPdf ? "Preparing PDF..." : "Download PDF"}
          </button>
          <Link
            to={`/payments?invoice=${invoice.id}`}
            className="secondary-button"
          >
            Record Payment
          </Link>

          <button
            onClick={handleDelete}
            className="danger-button"
          >
            Delete
          </button>
        </div>
      </div>

      {pdfError && <p className="error-message">{pdfError}</p>}

      {/* Invoice Summary */}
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
          <strong>
            {invoice.due_date || "Not set"}
          </strong>
        </div>

        <div className="invoice-card">
          <span>Project</span>
          <strong>
            {invoice.project_name || "No project"}
          </strong>
        </div>
      </div>

      {/* Invoice Items */}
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

                  <td>
                    ₹{formatCurrency(item.unit_price)}
                  </td>

                  <td>
                    ₹{formatCurrency(item.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Invoice Totals */}
      <section className="invoice-section invoice-totals-section">
        <div className="invoice-totals">
          <div>
            <span>Subtotal</span>

            <strong>
              ₹{formatCurrency(invoice.subtotal)}
            </strong>
          </div>

          <div>
            <span>Discount</span>

            <strong>
              ₹{formatCurrency(invoice.discount)}
            </strong>
          </div>

          <div>
            <span>Tax</span>

            <strong>
              ₹{formatCurrency(invoice.tax)}
            </strong>
          </div>

          <div className="invoice-total">
            <span>Total</span>

            <strong>
              ₹{formatCurrency(invoice.total)}
            </strong>
          </div>

          <div>
            <span>Amount Paid</span>

            <strong>
              ₹{formatCurrency(invoice.amount_paid)}
            </strong>
          </div>

          <div className="balance-due">
            <span>Balance Due</span>

            <strong>
              ₹{formatCurrency(invoice.balance_due)}
            </strong>
          </div>
        </div>
      </section>

      {/* Payment History */}
      <section className="invoice-section">
        <div className="invoice-section-header">
          <div>
            <h2>Payment History</h2>

            <p>
              {payments.length} payment
              {payments.length === 1 ? "" : "s"} recorded
            </p>
          </div>

          <Link
            to={`/payments?invoice=${invoice.id}`}
            className="secondary-button"
          >
            Record Payment
          </Link>
        </div>

        {payments.length === 0 ? (
          <div className="invoice-empty-state">
            No payments recorded for this invoice.
          </div>
        ) : (
          <div className="invoice-items-table">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Notes</th>
                </tr>
              </thead>

              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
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
                      {getPaymentMethodLabel(
                        payment.method
                      )}
                    </td>

                    <td>
                      {payment.reference || "-"}
                    </td>

                    <td>
                      {payment.notes || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Notes */}
      {invoice.notes && (
        <section className="invoice-section">
          <h2>Notes</h2>

          <p>{invoice.notes}</p>
        </section>
      )}

      {/* Terms */}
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
