import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import "./RecurringInvoices.css";

const emptyItem = {
  description: "",
  quantity: "1",
  unit_price: "",
};

const initialForm = {
  name: "",
  client: "",
  project: "",
  estimate: "",
  frequency: "MONTHLY",
  start_date: new Date().toISOString().split("T")[0],
  end_date: "",
  next_invoice_date: new Date().toISOString().split("T")[0],
  due_days: "30",
  discount: "0",
  tax: "0",
  notes: "",
  terms: "",
  is_active: true,
};

function RecurringInvoices() {
  const [recurringInvoices, setRecurringInvoices] = useState([]);
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [estimates, setEstimates] = useState([]);

  const [form, setForm] = useState(initialForm);
  const [items, setItems] = useState([{ ...emptyItem }]);

  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingId, setGeneratingId] = useState(null);
  const [error, setError] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);

      const [
        recurringResponse,
        clientsResponse,
        projectsResponse,
        estimatesResponse,
      ] = await Promise.all([
        api.get("invoices/recurring/"),
        api.get("projects/clients/"),
        api.get("projects/"),
        api.get("estimates/"),
      ]);

      setRecurringInvoices(recurringResponse.data);
      setClients(clientsResponse.data);
      setProjects(projectsResponse.data);
      setEstimates(estimatesResponse.data);
      setError("");
    } catch (err) {
      console.error(err);
      setError("Failed to load recurring invoices.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredProjects = useMemo(() => {
    if (!form.client) return projects;

    return projects.filter(
      (project) => String(project.client) === String(form.client)
    );
  }, [projects, form.client]);

  const filteredEstimates = useMemo(() => {
    if (!form.client) return estimates;

    return estimates.filter(
      (estimate) => String(estimate.client) === String(form.client)
    );
  }, [estimates, form.client]);

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum +
          Number(item.quantity || 0) * Number(item.unit_price || 0),
        0
      ),
    [items]
  );

  const total = Math.max(
    subtotal - Number(form.discount || 0),
    0
  ) + Number(form.tax || 0);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleClientChange = (event) => {
    const client = event.target.value;

    setForm((current) => ({
      ...current,
      client,
      project: "",
      estimate: "",
    }));
  };

  const handleItemChange = (index, field, value) => {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      )
    );
  };

  const addItem = () => {
    setItems((current) => [...current, { ...emptyItem }]);
  };

  const removeItem = (index) => {
    setItems((current) => {
      if (current.length === 1) return current;
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
  };

  const resetForm = () => {
    setForm(initialForm);
    setItems([{ ...emptyItem }]);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      setError("Recurring invoice name is required.");
      return;
    }

    if (!form.client) {
      setError("Please select a client.");
      return;
    }

    if (!items.some((item) => item.description.trim())) {
      setError("Add at least one invoice item.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      await api.post("invoices/recurring/", {
        name: form.name.trim(),
        client: Number(form.client),
        project: form.project ? Number(form.project) : null,
        estimate: form.estimate ? Number(form.estimate) : null,
        frequency: form.frequency,
        start_date: form.start_date,
        end_date: form.end_date || null,
        next_invoice_date: form.next_invoice_date,
        due_days: Number(form.due_days),
        discount: form.discount || "0",
        tax: form.tax || "0",
        notes: form.notes.trim(),
        terms: form.terms.trim(),
        is_active: form.is_active,
        items: items
          .filter((item) => item.description.trim())
          .map((item) => ({
            description: item.description.trim(),
            quantity: item.quantity || "1",
            unit_price: item.unit_price || "0",
          })),
      });

      resetForm();
      setShowForm(false);
      await loadData();
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail ||
          "Failed to create recurring invoice."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async (id) => {
    if (!window.confirm("Generate an invoice from this recurring invoice?")) {
      return;
    }

    try {
      setGeneratingId(id);
      setError("");

      const response = await api.post(
        `invoices/recurring/${id}/generate/`
      );

      await loadData();

      window.alert(
        `Invoice ${response.data.invoice_number} generated successfully.`
      );
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail ||
          "Failed to generate invoice."
      );
    } finally {
      setGeneratingId(null);
    }
  };

  const toggleActive = async (invoice) => {
    try {
      await api.patch(`invoices/recurring/${invoice.id}/`, {
        is_active: !invoice.is_active,
      });

      await loadData();
    } catch (err) {
      console.error(err);
      setError("Failed to update recurring invoice.");
    }
  };

  return (
    <div className="recurring-invoices-page">
      <div className="page-header">
        <div>
          <h1>Recurring Invoices</h1>
          <p>Manage scheduled invoice templates.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => {
            setError("");
            setShowForm((current) => !current);
          }}
        >
          {showForm ? "Cancel" : "+ New Recurring Invoice"}
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      {showForm && (
        <form className="recurring-form" onSubmit={handleSubmit}>
          <h2>Create Recurring Invoice</h2>

          <div className="form-grid">
            <label>
              Name
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Monthly Development"
                required
              />
            </label>

            <label>
              Client
              <select
                name="client"
                value={form.client}
                onChange={handleClientChange}
                required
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
                value={form.project}
                onChange={handleChange}
              >
                <option value="">No project</option>
                {filteredProjects.map((project) => (
                  <option key={project.id} value={project.id}>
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
                  <option key={estimate.id} value={estimate.id}>
                    {estimate.estimate_number}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Frequency
              <select
                name="frequency"
                value={form.frequency}
                onChange={handleChange}
              >
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </label>

            <label>
              Due After (days)
              <input
                type="number"
                name="due_days"
                min="0"
                value={form.due_days}
                onChange={handleChange}
              />
            </label>

            <label>
              Start Date
              <input
                type="date"
                name="start_date"
                value={form.start_date}
                onChange={handleChange}
                required
              />
            </label>

            <label>
              Next Invoice Date
              <input
                type="date"
                name="next_invoice_date"
                value={form.next_invoice_date}
                onChange={handleChange}
                required
              />
            </label>

            <label>
              End Date
              <input
                type="date"
                name="end_date"
                value={form.end_date}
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

            <label className="checkbox-label">
              <input
                type="checkbox"
                name="is_active"
                checked={form.is_active}
                onChange={handleChange}
              />
              Active
            </label>
          </div>

          <h3>Invoice Items</h3>

          <div className="recurring-items">
            {items.map((item, index) => (
              <div className="item-row" key={index}>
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
                  placeholder="Qty"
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

                <button
                  type="button"
                  className="remove-button"
                  onClick={() => removeItem(index)}
                >
                  Remove
                </button>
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

          <div className="form-total">
            <span>Estimated Total</span>
            <strong>₹{total.toLocaleString()}</strong>
          </div>

          <div className="text-fields">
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

          <button
            type="submit"
            className="primary-button"
            disabled={saving}
          >
            {saving ? "Saving..." : "Create Recurring Invoice"}
          </button>
        </form>
      )}

      <div className="recurring-table-wrapper">
        {loading ? (
          <p>Loading recurring invoices...</p>
        ) : recurringInvoices.length === 0 ? (
          <p>No recurring invoices found.</p>
        ) : (
          <table className="recurring-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Client</th>
                <th>Frequency</th>
                <th>Next Invoice</th>
                <th>Items</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {recurringInvoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td>
                    <strong>{invoice.name}</strong>
                  </td>

                  <td>{invoice.client_name}</td>

                  <td>{invoice.frequency}</td>

                  <td>{invoice.next_invoice_date}</td>

                  <td>{invoice.items.length}</td>

                  <td>
                    <span
                      className={
                        invoice.is_active
                          ? "status-active"
                          : "status-inactive"
                      }
                    >
                      {invoice.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td>
                    <div className="table-actions">
                      <Link
                        to={`/invoices/recurring/${invoice.id}`}
                        className="action-link"
                      >
                        View
                      </Link>

                      <button
                        className="generate-button"
                        onClick={() => handleGenerate(invoice.id)}
                        disabled={
                          !invoice.is_active ||
                          generatingId === invoice.id
                        }
                      >
                        {generatingId === invoice.id
                          ? "Generating..."
                          : "Generate"}
                      </button>

                      <button
                        className="toggle-button"
                        onClick={() => toggleActive(invoice)}
                      >
                        {invoice.is_active
                          ? "Deactivate"
                          : "Activate"}
                      </button>
                    </div>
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

export default RecurringInvoices;
