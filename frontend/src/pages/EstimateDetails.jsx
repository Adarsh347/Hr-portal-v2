import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import api from "../services/api";
import { downloadBlobResponse, getPdfDownloadError } from "../services/download";
import "./EstimateDetails.css";

const statusLabel = {
  DRAFT: "Draft",
  SENT: "Sent",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  EXPIRED: "Expired",
};

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

export default function EstimateDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [estimate, setEstimate] = useState(null);
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);

  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [projectMessage, setProjectMessage] = useState("");
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");

  const [form, setForm] = useState(null);

  useEffect(() => {
    loadEstimate();
    loadOptions();
  }, [id]);

  async function loadEstimate() {
    try {
      setLoading(true);

      const response = await api.get(`estimates/${id}/`);
      setEstimate(response.data);
      setForm(response.data);
    } catch (error) {
      console.error("Failed to load estimate:", error);
    } finally {
      setLoading(false);
    }
  }

  async function loadOptions() {
    try {
      const [clientsResponse, projectsResponse] = await Promise.all([
        api.get("projects/clients/"),
        api.get("projects/"),
      ]);

      setClients(clientsResponse.data);
      setProjects(projectsResponse.data);
    } catch (error) {
      console.error("Failed to load options:", error);
    }
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    if (name === "client") {
      setForm((current) => ({
        ...current,
        client: value,
        project: "",
      }));
    }
  }

  function handleItemChange(index, field, value) {
    setForm((current) => {
      const items = [...current.items];

      items[index] = {
        ...items[index],
        [field]: value,
      };

      return {
        ...current,
        items,
      };
    });
  }

  function addItem() {
    setForm((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          description: "",
          quantity: "1",
          unit_price: "0",
        },
      ],
    }));
  }

  function removeItem(index) {
    setForm((current) => ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  const subtotal = (form?.items || []).reduce(
    (sum, item) =>
      sum +
      Number(item.quantity || 0) * Number(item.unit_price || 0),
    0
  );

  const discount = Number(form?.discount || 0);
  const tax = Number(form?.tax || 0);
  const total = Math.max(subtotal - discount, 0) + tax;

  async function handleSave() {
    try {
      setSaving(true);

      const payload = {
        client: Number(form.client),
        project: form.project ? Number(form.project) : null,
        issue_date: form.issue_date,
        expiry_date: form.expiry_date || null,
        notes: form.notes || "",
        terms: form.terms || "",
        discount: form.discount || 0,
        tax: form.tax || 0,
        items: form.items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
        })),
      };

      const response = await api.put(`estimates/${id}/`, payload);

      setEstimate(response.data);
      setForm(response.data);
      setEditing(false);
    } catch (error) {
      console.error("Failed to update estimate:", error);
      alert(
        error.response?.data?.detail ||
          "Failed to update estimate."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSend() {
    try {
      setSending(true);
      const response = await api.post(`estimates/${id}/send/`);
      setEstimate(response.data);
      setForm(response.data);
      alert("Estimate sent to the client.");
    } catch (error) {
      console.error("Failed to send estimate:", error);
      alert(
        error.response?.data?.status?.[0] ||
          error.response?.data?.detail ||
          "Failed to send estimate."
      );
    } finally {
      setSending(false);
    }
  }

  async function handleCreateProject() {
    setCreatingProject(true);
    setProjectMessage("");
    try {
      const response = await api.post(`estimates/${id}/create-project/`);
      setEstimate(response.data);
      setForm(response.data);
      setProjectMessage("Project created from the accepted estimate.");
    } catch (error) {
      setProjectMessage(
        error.response?.data?.status?.[0] ||
          error.response?.data?.detail ||
          "Could not create a project from this estimate."
      );
    } finally {
      setCreatingProject(false);
    }
  }

  async function handleCreateInvoice() {
    setCreatingInvoice(true);
    setInvoiceError("");
    try {
      const response = await api.post(`invoices/from-estimate/${id}/`);
      setEstimate((current) => ({ ...current, invoice: response.data.id }));
      setForm((current) => ({ ...current, invoice: response.data.id }));
    } catch (error) {
      const apiError =
        error.response?.data?.items ||
        error.response?.data?.status ||
        error.response?.data?.detail;
      setInvoiceError(
        (Array.isArray(apiError) ? apiError[0] : apiError) ||
          "Could not create an invoice from this estimate."
      );
    } finally {
      setCreatingInvoice(false);
    }
  }

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    setPdfError("");
    try {
      const response = await api.get(`estimates/${id}/pdf/`, {
        responseType: "blob",
      });
      downloadBlobResponse(
        response,
        `estimate-${estimate.estimate_number}.pdf`
      );
    } catch (error) {
      console.error("Failed to download Estimate PDF:", error);
      setPdfError(getPdfDownloadError(error.response?.status));
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm(
      "Are you sure you want to delete this estimate?"
    );

    if (!confirmed) return;

    try {
      await api.delete(`estimates/${id}/`);
      navigate("/estimates");
    } catch (error) {
      console.error("Failed to delete estimate:", error);
      alert("Failed to delete estimate.");
    }
  }

  if (loading) {
    return <div className="estimate-details-page">Loading...</div>;
  }

  if (!estimate || !form) {
    return (
      <div className="estimate-details-page">
        <p>Estimate not found.</p>
        <Link to="/estimates">← Back to Estimates</Link>
      </div>
    );
  }

  const availableProjects = projects.filter(
    (project) => String(project.client || "") === String(form.client)
  );

  return (
    <div className="estimate-details-page">
      <div className="estimate-details-header">
        <div>
          <Link to="/estimates" className="back-link">
            ← Back to Estimates
          </Link>

          <h1>{estimate.estimate_number}</h1>

          <span className={`estimate-status status-${estimate.status.toLowerCase()}`}>
            {statusLabel[estimate.status] || estimate.status}
          </span>
        </div>

        <div className="estimate-actions">
          {!editing && (
            <>
              <button onClick={handleDownloadPdf} disabled={downloadingPdf}>
                {downloadingPdf ? "Preparing PDF..." : "Download PDF"}
              </button>
              {estimate.status === "DRAFT" && (
                <button onClick={handleSend} disabled={sending}>
                  {sending ? "Sending..." : "Send to Client"}
                </button>
              )}
              {estimate.status === "ACCEPTED" && !estimate.project && (
                <button onClick={handleCreateProject} disabled={creatingProject}>
                  {creatingProject ? "Creating Project…" : "Create Project"}
                </button>
              )}
              {estimate.invoice ? (
                <Link className="estimate-invoice-link" to={`/invoices/${estimate.invoice}`}>
                  View Invoice
                </Link>
              ) : estimate.status === "ACCEPTED" && (
                <button onClick={handleCreateInvoice} disabled={creatingInvoice}>
                  {creatingInvoice ? "Creating Invoice…" : "Create Invoice"}
                </button>
              )}
              <button onClick={() => setEditing(true)}>
                <Pencil size={14} aria-hidden="true" /> Edit
              </button>

              <button
                className="danger-button"
                onClick={handleDelete}
              >
                <Trash2 size={14} aria-hidden="true" /> Delete
              </button>
            </>
          )}
        </div>
      </div>

      {pdfError && <p role="alert" className="estimate-pdf-error">{pdfError}</p>}
      {projectMessage && (
        <p
          role="status"
          className={estimate.project ? "estimate-project-success" : "estimate-pdf-error"}
        >
          {projectMessage}
        </p>
      )}
      {invoiceError && <p role="alert" className="estimate-pdf-error">{invoiceError}</p>}

      {editing ? (
        <div className="estimate-edit-form">
          <h2>Edit Estimate</h2>

          <div className="form-grid">
            <label>
              Estimate Number
              <input
                value={estimate.estimate_number}
                readOnly
              />
            </label>

            <label>
              Client
              <select
                name="client"
                value={form.client}
                onChange={handleChange}
              >
                <option value="">Select client</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.company || client.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Project
              <select
                name="project"
                value={form.project || ""}
                onChange={handleChange}
              >
                <option value="">No project</option>
                {availableProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Issue Date
              <input
                type="date"
                name="issue_date"
                value={form.issue_date}
                onChange={handleChange}
              />
            </label>

            <label>
              Expiry Date
              <input
                type="date"
                name="expiry_date"
                value={form.expiry_date || ""}
                onChange={handleChange}
              />
            </label>

            <label>
              Discount
              <input
                type="number"
                min="0"
                step="0.01"
                name="discount"
                value={form.discount}
                onChange={handleChange}
              />
            </label>

            <label>
              Tax
              <input
                type="number"
                min="0"
                step="0.01"
                name="tax"
                value={form.tax}
                onChange={handleChange}
              />
            </label>
          </div>

          <h3>Line Items</h3>

          <div className="estimate-items-edit">
            {form.items.map((item, index) => (
              <div className="estimate-item-edit" key={item.id || index}>
                <input
                  placeholder="Description"
                  value={item.description}
                  onChange={(e) =>
                    handleItemChange(
                      index,
                      "description",
                      e.target.value
                    )
                  }
                />

                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Quantity"
                  value={item.quantity}
                  onChange={(e) =>
                    handleItemChange(
                      index,
                      "quantity",
                      e.target.value
                    )
                  }
                />

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Unit price"
                  value={item.unit_price}
                  onChange={(e) =>
                    handleItemChange(
                      index,
                      "unit_price",
                      e.target.value
                    )
                  }
                />

                <button
                  type="button"
                  className="danger-button"
                  onClick={() => removeItem(index)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <button type="button" onClick={addItem}>
            + Add Item
          </button>

          <label className="full-width-field">
            Notes
            <textarea
              name="notes"
              value={form.notes || ""}
              onChange={handleChange}
            />
          </label>

          <label className="full-width-field">
            Terms
            <textarea
              name="terms"
              value={form.terms || ""}
              onChange={handleChange}
            />
          </label>

          <div className="estimate-total-preview">
            <div>
              <span>Subtotal</span>
              <strong>{formatCurrency(subtotal)}</strong>
            </div>

            <div>
              <span>Discount</span>
              <strong>{formatCurrency(discount)}</strong>
            </div>

            <div>
              <span>Tax</span>
              <strong>{formatCurrency(tax)}</strong>
            </div>

            <div className="grand-total">
              <span>Total</span>
              <strong>{formatCurrency(total)}</strong>
            </div>
          </div>

          <div className="form-actions">
            <button onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </button>

            <button
              type="button"
              onClick={() => {
                setForm(estimate);
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="estimate-view">
          <div className="estimate-meta-grid">
            <div>
              <span>Client</span>
              <strong>{estimate.client_name}</strong>
            </div>

            <div>
              <span>Project</span>
              <strong>
                {estimate.project ? (
                  <Link to={`/projects/${estimate.project}`}>
                    {estimate.project_name || `Project #${estimate.project}`}
                  </Link>
                ) : "No project"}
              </strong>
            </div>

            <div>
              <span>Issue Date</span>
              <strong>{estimate.issue_date}</strong>
            </div>

            <div>
              <span>Expiry Date</span>
              <strong>{estimate.expiry_date || "No expiry"}</strong>
            </div>

            <div>
              <span>Created By</span>
              <strong>{estimate.created_by_name || "Unknown"}</strong>
            </div>
          </div>

          <section className="estimate-section">
            <h2>Line Items</h2>

            <div className="estimate-items-table">
              <div className="estimate-item-row estimate-item-header">
                <span>Description</span>
                <span>Qty</span>
                <span>Unit Price</span>
                <span>Amount</span>
              </div>

              {estimate.items.map((item) => (
                <div className="estimate-item-row" key={item.id}>
                  <span>{item.description}</span>
                  <span>{item.quantity}</span>
                  <span>{formatCurrency(item.unit_price)}</span>
                  <span>{formatCurrency(item.amount)}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="estimate-summary">
            <div>
              <span>Subtotal</span>
              <strong>{formatCurrency(estimate.subtotal)}</strong>
            </div>

            <div>
              <span>Discount</span>
              <strong>{formatCurrency(estimate.discount)}</strong>
            </div>

            <div>
              <span>Tax</span>
              <strong>{formatCurrency(estimate.tax)}</strong>
            </div>

            <div className="grand-total">
              <span>Total</span>
              <strong>{formatCurrency(estimate.total)}</strong>
            </div>
          </section>

          {estimate.notes && (
            <section className="estimate-section">
              <h2>Notes</h2>
              <p>{estimate.notes}</p>
            </section>
          )}

          {estimate.terms && (
            <section className="estimate-section">
              <h2>Terms</h2>
              <p>{estimate.terms}</p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
