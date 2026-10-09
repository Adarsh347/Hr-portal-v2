import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import "./Invoices.css";

const STATUS_OPTIONS = [
  "DRAFT",
  "SENT",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "CANCELLED",
];

const statusLabel = {
  DRAFT: "Draft",
  SENT: "Sent",
  PARTIALLY_PAID: "Partially Paid",
  PAID: "Paid",
  OVERDUE: "Overdue",
  CANCELLED: "Cancelled",
};

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

export default function Invoices() {
  const [invoices, setInvoices] = useState([]);
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [estimates, setEstimates] = useState([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    invoice_number: "",
    client: "",
    project: "",
    estimate: "",
    issue_date: new Date().toISOString().split("T")[0],
    due_date: "",
    status: "DRAFT",
    discount: "0",
    tax: "0",
    amount_paid: "0",
    notes: "",
    terms: "",
    items: [
      {
        description: "",
        quantity: "1",
        unit_price: "0",
      },
    ],
  });

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      setLoading(true);

      const [
        invoicesResponse,
        clientsResponse,
        projectsResponse,
        estimatesResponse,
      ] = await Promise.all([
        api.get("invoices/"),
        api.get("projects/clients/"),
        api.get("projects/"),
        api.get("estimates/"),
      ]);

      setInvoices(invoicesResponse.data);
      setClients(clientsResponse.data);
      setProjects(projectsResponse.data);
      setEstimates(estimatesResponse.data);
    } catch (error) {
      console.error("Failed to load invoices:", error);
    } finally {
      setLoading(false);
    }
  }

  const filteredProjects = useMemo(() => {
    if (!form.client) return projects;

    return projects.filter(
      (project) =>
        String(project.client || "") === String(form.client)
    );
  }, [projects, form.client]);

  const filteredEstimates = useMemo(() => {
    return estimates.filter(
      (estimate) =>
        estimate.status === "ACCEPTED" &&
        (!form.client || String(estimate.client || "") === String(form.client)) &&
        !estimate.invoice
    );
  }, [estimates, form.client]);

  const subtotal = form.items.reduce(
    (sum, item) =>
      sum +
      Number(item.quantity || 0) *
        Number(item.unit_price || 0),
    0
  );

  const discount = Number(form.discount || 0);
  const tax = Number(form.tax || 0);

  const total =
    Math.max(subtotal - discount, 0) + tax;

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
        estimate: "",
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
      items: current.items.filter(
        (_, itemIndex) => itemIndex !== index
      ),
    }));
  }

  function resetForm() {
    setForm({
      invoice_number: "",
      client: "",
      project: "",
      estimate: "",
      issue_date: new Date().toISOString().split("T")[0],
      due_date: "",
      status: "DRAFT",
      discount: "0",
      tax: "0",
      amount_paid: "0",
      notes: "",
      terms: "",
      items: [
        {
          description: "",
          quantity: "1",
          unit_price: "0",
        },
      ],
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!form.invoice_number.trim()) {
      alert("Invoice number is required.");
      return;
    }

    if (!form.client) {
      alert("Please select a client.");
      return;
    }

    const validItems = form.items.filter(
      (item) => item.description.trim()
    );

    if (!validItems.length) {
      alert("Add at least one invoice item.");
      return;
    }

    try {
      setSubmitting(true);

      const payload = {
        invoice_number: form.invoice_number.trim(),
        client: Number(form.client),
        project: form.project
          ? Number(form.project)
          : null,
        estimate: form.estimate
          ? Number(form.estimate)
          : null,
        issue_date: form.issue_date,
        due_date: form.due_date || null,
        status: form.status,
        discount: form.discount || 0,
        tax: form.tax || 0,
        amount_paid: form.amount_paid || 0,
        notes: form.notes.trim(),
        terms: form.terms.trim(),
        items: validItems.map((item) => ({
          description: item.description.trim(),
          quantity: item.quantity,
          unit_price: item.unit_price,
        })),
      };

      await api.post("invoices/", payload);

      resetForm();
      setShowForm(false);
      await loadData();
    } catch (error) {
      console.error("Failed to create invoice:", error);

      alert(
        error.response?.data?.detail ||
          "Failed to create invoice."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="invoices-page">
      <div className="invoices-header">
        <div>
          <h1>Invoices</h1>
          <p>Manage invoices and outstanding balances.</p>
        </div>

        <button
          onClick={() => setShowForm((current) => !current)}
        >
          {showForm ? "Close" : "+ New Invoice"}
        </button>
      </div>

      {showForm && (
        <form
          className="invoice-form"
          onSubmit={handleSubmit}
        >
          <h2>Create Invoice</h2>

          <div className="invoice-form-grid">
            <label>
              Invoice Number
              <input
                name="invoice_number"
                value={form.invoice_number}
                onChange={handleChange}
                placeholder="e.g. INV-002"
                required
              />
            </label>

            <label>
              Client
              <select
                name="client"
                value={form.client}
                onChange={handleChange}
                required
              >
                <option value="">Select client</option>

                {clients.map((client) => (
                  <option
                    key={client.id}
                    value={client.id}
                  >
                    {client.company || client.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Project
              <select
                name="project"
                value={form.project}
                onChange={handleChange}
              >
                <option value="">No project</option>

                {filteredProjects.map((project) => (
                  <option
                    key={project.id}
                    value={project.id}
                  >
                    {project.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Estimate
              <select
                name="estimate"
                value={form.estimate}
                onChange={handleChange}
              >
                <option value="">No estimate</option>

                {filteredEstimates.map((estimate) => (
                  <option
                    key={estimate.id}
                    value={estimate.id}
                  >
                    {estimate.estimate_number}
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
                required
              />
            </label>

            <label>
              Due Date
              <input
                type="date"
                name="due_date"
                value={form.due_date}
                onChange={handleChange}
              />
            </label>

            <label>
              Status
              <select
                name="status"
                value={form.status}
                onChange={handleChange}
              >
                {STATUS_OPTIONS.map((status) => (
                  <option
                    key={status}
                    value={status}
                  >
                    {statusLabel[status]}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Amount Paid
              <input
                type="number"
                min="0"
                step="0.01"
                name="amount_paid"
                value={form.amount_paid}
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

          <h3>Invoice Items</h3>

          <div className="invoice-items">
            {form.items.map((item, index) => (
              <div
                className="invoice-item"
                key={index}
              >
                <input
                  placeholder="Description"
                  value={item.description}
                  onChange={(event) =>
                    handleItemChange(
                      index,
                      "description",
                      event.target.value
                    )
                  }
                />

                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Quantity"
                  value={item.quantity}
                  onChange={(event) =>
                    handleItemChange(
                      index,
                      "quantity",
                      event.target.value
                    )
                  }
                />

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Unit Price"
                  value={item.unit_price}
                  onChange={(event) =>
                    handleItemChange(
                      index,
                      "unit_price",
                      event.target.value
                    )
                  }
                />

                <span>
                  {formatCurrency(
                    Number(item.quantity || 0) *
                      Number(item.unit_price || 0)
                  )}
                </span>

                {form.items.length > 1 && (
                  <button
                    type="button"
                    className="remove-item"
                    onClick={() => removeItem(index)}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            className="secondary-button"
            onClick={addItem}
          >
            + Add Item
          </button>

          <div className="invoice-notes">
            <label>
              Notes
              <textarea
                name="notes"
                value={form.notes}
                onChange={handleChange}
                rows="3"
              />
            </label>

            <label>
              Terms
              <textarea
                name="terms"
                value={form.terms}
                onChange={handleChange}
                rows="3"
              />
            </label>
          </div>

          <div className="invoice-total-preview">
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

            <div className="invoice-grand-total">
              <span>Total</span>
              <strong>{formatCurrency(total)}</strong>
            </div>
          </div>

          <div className="invoice-form-actions">
            <button
              type="submit"
              disabled={submitting}
            >
              {submitting
                ? "Creating..."
                : "Create Invoice"}
            </button>
          </div>
        </form>
      )}

      <div className="invoice-list">
        {loading ? (
          <p>Loading invoices...</p>
        ) : invoices.length === 0 ? (
          <p>No invoices found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Client</th>
                <th>Project</th>
                <th>Issue Date</th>
                <th>Status</th>
                <th>Total</th>
                <th>Balance Due</th>
              </tr>
            </thead>

            <tbody>
              {invoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td>
                    <Link
                      to={`/invoices/${invoice.id}`}
                    >
                      {invoice.invoice_number}
                    </Link>
                  </td>

                  <td>{invoice.client_name}</td>

                  <td>
                    {invoice.project_name ||
                      "No project"}
                  </td>

                  <td>{invoice.issue_date}</td>

                  <td>
                    <span
                      className={`invoice-status status-${invoice.status.toLowerCase()}`}
                    >
                      {statusLabel[invoice.status] ||
                        invoice.status}
                    </span>
                  </td>

                  <td>
                    {formatCurrency(invoice.total)}
                  </td>

                  <td>
                    {formatCurrency(
                      invoice.balance_due
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
