import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import "./Estimates.css";

const emptyItem = () => ({
  description: "",
  quantity: "1",
  unit_price: "",
});

const initialForm = {
  estimate_number: "",
  client: "",
  project: "",
  issue_date: new Date().toISOString().split("T")[0],
  expiry_date: "",
  status: "DRAFT",
  notes: "",
  terms: "",
  discount: "0",
  tax: "0",
  items: [emptyItem()],
};

function Estimates() {
  const [estimates, setEstimates] = useState([]);
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);

  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);

      const [estimatesRes, clientsRes, projectsRes] =
        await Promise.all([
          api.get("estimates/"),
          api.get("projects/clients/"),
          api.get("projects/"),
        ]);

      setEstimates(estimatesRes.data);
      setClients(clientsRes.data);
      setProjects(projectsRes.data);
    } catch (error) {
      console.error(
        "Failed to load estimate data:",
        error
      );
    } finally {
      setLoading(false);
    }
  };

  const filteredProjects = useMemo(() => {
    if (!form.client) {
      return projects;
    }

    return projects.filter(
      (project) =>
        String(project.client) === String(form.client)
    );
  }, [projects, form.client]);

  const subtotal = useMemo(() => {
    return form.items.reduce((total, item) => {
      const quantity = Number(item.quantity || 0);
      const unitPrice = Number(
        item.unit_price || 0
      );

      return total + quantity * unitPrice;
    }, 0);
  }, [form.items]);

  const discount = Number(form.discount || 0);
  const tax = Number(form.tax || 0);

  const total = Math.max(
    subtotal - discount,
    0
  ) + tax;

  const handleChange = (event) => {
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
  };

  const handleItemChange = (
    index,
    field,
    value
  ) => {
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
  };

  const addItem = () => {
    setForm((current) => ({
      ...current,
      items: [
        ...current.items,
        emptyItem(),
      ],
    }));
  };

  const removeItem = (index) => {
    setForm((current) => {
      if (current.items.length === 1) {
        return current;
      }

      return {
        ...current,
        items: current.items.filter(
          (_, itemIndex) =>
            itemIndex !== index
        ),
      };
    });
  };

  const resetForm = () => {
    setForm({
      ...initialForm,
      issue_date:
        new Date()
          .toISOString()
          .split("T")[0],
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.estimate_number.trim()) {
      alert("Please enter an estimate number.");
      return;
    }

    if (!form.client) {
      alert("Please select a client.");
      return;
    }

    if (form.items.some(
      (item) =>
        !item.description.trim() ||
        Number(item.quantity) <= 0 ||
        Number(item.unit_price) < 0
    )) {
      alert(
        "Please complete all line items correctly."
      );
      return;
    }

    try {
      setSubmitting(true);

      const payload = {
        estimate_number:
          form.estimate_number.trim(),
        client: Number(form.client),
        project: form.project
          ? Number(form.project)
          : null,
        issue_date: form.issue_date,
        expiry_date:
          form.expiry_date || null,
        status: form.status,
        notes: form.notes.trim(),
        terms: form.terms.trim(),
        discount: form.discount || "0",
        tax: form.tax || "0",
        items: form.items.map((item) => ({
          description:
            item.description.trim(),
          quantity: item.quantity,
          unit_price: item.unit_price,
        })),
      };

      await api.post(
        "estimates/",
        payload
      );

      alert("Estimate created successfully.");

      resetForm();
      setShowForm(false);

      await loadData();
    } catch (error) {
      console.error(
        "Failed to create estimate:",
        error
      );

      const detail =
        error?.response?.data;

      if (detail) {
        alert(
          typeof detail === "string"
            ? detail
            : JSON.stringify(detail)
        );
      } else {
        alert(
          "Failed to create estimate."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat(
      "en-IN",
      {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }
    ).format(Number(value || 0));
  };

  return (
    <div className="estimates-page">
      <div className="estimates-header">
        <div>
          <h1>Estimates</h1>
          <p>
            Create and manage client estimates.
          </p>
        </div>

        <button
          className="estimate-primary-btn"
          onClick={() =>
            setShowForm((current) => !current)
          }
        >
          {showForm
            ? "Close"
            : "+ New Estimate"}
        </button>
      </div>

      {showForm && (
        <form
          className="estimate-form"
          onSubmit={handleSubmit}
        >
          <div className="estimate-form-header">
            <h2>Create Estimate</h2>
          </div>

          <div className="estimate-form-grid">
            <div className="estimate-field">
              <label>Estimate Number *</label>
              <input
                type="text"
                name="estimate_number"
                value={
                  form.estimate_number
                }
                onChange={handleChange}
                placeholder="e.g. EST-002"
                required
              />
            </div>

            <div className="estimate-field">
              <label>Client *</label>
              <select
                name="client"
                value={form.client}
                onChange={handleChange}
                required
              >
                <option value="">
                  Select client
                </option>

                {clients.map((client) => (
                  <option
                    key={client.id}
                    value={client.id}
                  >
                    {client.company ||
                      client.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="estimate-field">
              <label>Project</label>
              <select
                name="project"
                value={form.project}
                onChange={handleChange}
              >
                <option value="">
                  No project
                </option>

                {filteredProjects.map(
                  (project) => (
                    <option
                      key={project.id}
                      value={project.id}
                    >
                      {project.name} (
                      {project.code})
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="estimate-field">
              <label>Status</label>
              <select
                name="status"
                value={form.status}
                onChange={handleChange}
              >
                <option value="DRAFT">
                  Draft
                </option>
                <option value="SENT">
                  Sent
                </option>
                <option value="ACCEPTED">
                  Accepted
                </option>
                <option value="DECLINED">
                  Declined
                </option>
                <option value="EXPIRED">
                  Expired
                </option>
              </select>
            </div>

            <div className="estimate-field">
              <label>Issue Date *</label>
              <input
                type="date"
                name="issue_date"
                value={form.issue_date}
                onChange={handleChange}
                required
              />
            </div>

            <div className="estimate-field">
              <label>Expiry Date</label>
              <input
                type="date"
                name="expiry_date"
                value={form.expiry_date}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="estimate-items-section">
            <div className="estimate-section-header">
              <h3>Line Items</h3>

              <button
                type="button"
                className="estimate-secondary-btn"
                onClick={addItem}
              >
                + Add Item
              </button>
            </div>

            <div className="estimate-items">
              {form.items.map(
                (item, index) => (
                  <div
                    className="estimate-item-row"
                    key={index}
                  >
                    <div className="estimate-field item-description">
                      <label>
                        Description
                      </label>

                      <input
                        type="text"
                        value={
                          item.description
                        }
                        onChange={(event) =>
                          handleItemChange(
                            index,
                            "description",
                            event.target.value
                          )
                        }
                        placeholder="Service or item"
                        required
                      />
                    </div>

                    <div className="estimate-field item-quantity">
                      <label>
                        Quantity
                      </label>

                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={
                          item.quantity
                        }
                        onChange={(event) =>
                          handleItemChange(
                            index,
                            "quantity",
                            event.target.value
                          )
                        }
                        required
                      />
                    </div>

                    <div className="estimate-field item-price">
                      <label>
                        Unit Price
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={
                          item.unit_price
                        }
                        onChange={(event) =>
                          handleItemChange(
                            index,
                            "unit_price",
                            event.target.value
                          )
                        }
                        placeholder="0.00"
                        required
                      />
                    </div>

                    <div className="estimate-item-total">
                      <span>Amount</span>
                      <strong>
                        {formatCurrency(
                          Number(
                            item.quantity ||
                              0
                          ) *
                            Number(
                              item.unit_price ||
                                0
                            )
                        )}
                      </strong>
                    </div>

                    <button
                      type="button"
                      className="estimate-remove-btn"
                      onClick={() =>
                        removeItem(index)
                      }
                      disabled={
                        form.items.length ===
                        1
                      }
                      title="Remove item"
                    >
                      ✕
                    </button>
                  </div>
                )
              )}
            </div>
          </div>

          <div className="estimate-bottom-grid">
            <div>
              <div className="estimate-field">
                <label>Notes</label>
                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={handleChange}
                  rows="4"
                  placeholder="Notes for the client"
                />
              </div>

              <div className="estimate-field">
                <label>Terms</label>
                <textarea
                  name="terms"
                  value={form.terms}
                  onChange={handleChange}
                  rows="4"
                  placeholder="Payment terms and conditions"
                />
              </div>
            </div>

            <div className="estimate-summary">
              <div>
                <span>Subtotal</span>
                <strong>
                  {formatCurrency(
                    subtotal
                  )}
                </strong>
              </div>

              <div>
                <span>Discount</span>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  name="discount"
                  value={form.discount}
                  onChange={handleChange}
                />
              </div>

              <div>
                <span>Tax</span>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  name="tax"
                  value={form.tax}
                  onChange={handleChange}
                />
              </div>

              <div className="estimate-grand-total">
                <span>Total</span>
                <strong>
                  {formatCurrency(total)}
                </strong>
              </div>
            </div>
          </div>

          <div className="estimate-form-actions">
            <button
              type="button"
              className="estimate-cancel-btn"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="estimate-primary-btn"
              disabled={submitting}
            >
              {submitting
                ? "Creating..."
                : "Create Estimate"}
            </button>
          </div>
        </form>
      )}

      <div className="estimate-list-section">
        <div className="estimate-section-header">
          <h2>All Estimates</h2>
          <span>
            {estimates.length} estimate
            {estimates.length !== 1
              ? "s"
              : ""}
          </span>
        </div>

        {loading ? (
          <p className="estimate-empty">
            Loading estimates...
          </p>
        ) : estimates.length === 0 ? (
          <p className="estimate-empty">
            No estimates found.
          </p>
        ) : (
          <div className="estimate-table-wrapper">
            <table className="estimate-table">
              <thead>
                <tr>
                  <th>Estimate</th>
                  <th>Client</th>
                  <th>Project</th>
                  <th>Issue Date</th>
                  <th>Status</th>
                  <th>Total</th>
                </tr>
              </thead>

              <tbody>
                {estimates.map(
                  (estimate) => (
                    <tr key={estimate.id}>
                      <td>
                        <strong>
                          <Link to={`/estimates/${estimate.id}`}>
                            {estimate.estimate_number}
                          </Link>
                        </strong>
                      </td>

                      <td>
                        {estimate.client_name ||
                          "-"}
                      </td>

                      <td>
                        {estimate.project_name ||
                          "-"}
                      </td>

                      <td>
                        {estimate.issue_date}
                      </td>

                      <td>
                        <span
                          className={`estimate-status estimate-status-${estimate.status.toLowerCase()}`}
                        >
                          {estimate.status}
                        </span>
                      </td>

                      <td>
                        <strong>
                          {formatCurrency(
                            estimate.total
                          )}
                        </strong>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="estimate-back-link">
        <Link to="/projects">
          ← Back to Projects
        </Link>
      </div>
    </div>
  );
}

export default Estimates;
