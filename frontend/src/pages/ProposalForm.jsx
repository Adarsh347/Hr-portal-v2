import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import "./ProposalForm.css";

const STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "DECLINED", label: "Declined" },
  { value: "EXPIRED", label: "Expired" },
];

const emptyItem = () => ({
  description: "",
  quantity: "1",
  unit_price: "0",
});

function ProposalForm() {
  const { id } = useParams();
  const navigate = useNavigate();

  const isEditMode = Boolean(id);

  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [estimates, setEstimates] = useState([]);

  const [form, setForm] = useState({
    proposal_number: "",
    client: "",
    project: "",
    estimate: "",
    issue_date: new Date().toISOString().split("T")[0],
    expiry_date: "",
    status: "DRAFT",
    discount: "0",
    tax: "0",
    notes: "",
    terms: "",
  });

  const [items, setItems] = useState([emptyItem()]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadFormData();
  }, [id]);

  const loadFormData = async () => {
    try {
      setLoading(true);
      setError("");

      const clientsResponse = await api.get("projects/clients/");
      const projectsResponse = await api.get("projects/");
      const estimatesResponse = await api.get("estimates/");

      setClients(
        clientsResponse.data.results ||
          clientsResponse.data ||
          []
      );

      setProjects(
        projectsResponse.data.results ||
          projectsResponse.data ||
          []
      );

      setEstimates(
        estimatesResponse.data.results ||
          estimatesResponse.data ||
          []
      );

      if (isEditMode) {
        const proposalResponse = await api.get(
          `proposals/${id}/`
        );

        const proposal = proposalResponse.data;

        setForm({
          proposal_number: proposal.proposal_number || "",
          client: proposal.client || "",
          project: proposal.project || "",
          estimate: proposal.estimate || "",
          issue_date: proposal.issue_date || "",
          expiry_date: proposal.expiry_date || "",
          status: proposal.status || "DRAFT",
          discount: proposal.discount || "0",
          tax: proposal.tax || "0",
          notes: proposal.notes || "",
          terms: proposal.terms || "",
        });

        setItems(
          proposal.items?.length
            ? proposal.items.map((item) => ({
                description: item.description || "",
                quantity: String(item.quantity ?? 1),
                unit_price: String(item.unit_price ?? 0),
              }))
            : [emptyItem()]
        );
      }
    } catch (err) {
      console.error(
        "Proposal form loading error:",
        err
      );

      console.error(
        "FAILED URL:",
        err.config?.url
      );

      console.error(
        "STATUS:",
        err.response?.status
      );

      console.error(
        "RESPONSE:",
        err.response?.data
      );

      setError(
        `Failed: ${
          err.config?.url || "unknown URL"
        } (${
          err.response?.status ||
          "unknown status"
        })`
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
        String(project.client) ===
        String(form.client)
    );
  }, [projects, form.client]);

  const filteredEstimates = useMemo(() => {
    if (!form.client) {
      return estimates;
    }

    return estimates.filter(
      (estimate) =>
        String(estimate.client) ===
        String(form.client)
    );
  }, [estimates, form.client]);

  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => {
      const quantity =
        Number(item.quantity) || 0;

      const unitPrice =
        Number(item.unit_price) || 0;

      return (
        sum + quantity * unitPrice
      );
    }, 0);
  }, [items]);

  const discount =
    Number(form.discount) || 0;

  const tax =
    Number(form.tax) || 0;

  const total =
    Math.max(
      subtotal - discount,
      0
    ) + tax;

  const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString(
      "en-IN",
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    );
  };

  const handleChange = (event) => {
    const { name, value } =
      event.target;

    if (name === "client") {
      setForm((previous) => ({
        ...previous,
        client: value,
        project: "",
        estimate: "",
      }));

      return;
    }

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleItemChange = (
    index,
    field,
    value
  ) => {
    setItems((previous) =>
      previous.map(
        (item, itemIndex) =>
          itemIndex === index
            ? {
                ...item,
                [field]: value,
              }
            : item
      )
    );
  };

  const addItem = () => {
    setItems((previous) => [
      ...previous,
      emptyItem(),
    ]);
  };

  const removeItem = (index) => {
    if (items.length === 1) {
      setItems([emptyItem()]);
      return;
    }

    setItems((previous) =>
      previous.filter(
        (_, itemIndex) =>
          itemIndex !== index
      )
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    if (!form.proposal_number.trim()) {
      setError(
        "Proposal number is required."
      );
      return;
    }

    if (!form.client) {
      setError(
        "Please select a client."
      );
      return;
    }

    if (!form.issue_date) {
      setError(
        "Issue date is required."
      );
      return;
    }

    const validItems = items.filter(
      (item) =>
        item.description.trim()
    );

    if (validItems.length === 0) {
      setError(
        "Add at least one proposal item."
      );
      return;
    }

    const payload = {
      proposal_number:
        form.proposal_number.trim(),

      client: Number(form.client),

      project: form.project
        ? Number(form.project)
        : null,

      estimate: form.estimate
        ? Number(form.estimate)
        : null,

      issue_date:
        form.issue_date,

      expiry_date:
        form.expiry_date || null,

      status:
        form.status,

      discount:
        Number(form.discount) || 0,

      tax:
        Number(form.tax) || 0,

      notes:
        form.notes,

      terms:
        form.terms,

      items: validItems.map(
        (item) => ({
          description:
            item.description.trim(),

          quantity:
            Number(item.quantity) || 0,

          unit_price:
            Number(item.unit_price) || 0,
        })
      ),
    };

    try {
      setSaving(true);

      let response;

      if (isEditMode) {
        response = await api.put(
          `proposals/${id}/`,
          payload
        );
      } else {
        response = await api.post(
          "proposals/",
          payload
        );
      }

      navigate(
        `/proposals/${response.data.id}`
      );
    } catch (err) {
      console.error(
        "Proposal save error:",
        err
      );

      const data =
        err.response?.data;

      if (
        typeof data === "object" &&
        data !== null
      ) {
        const messages =
          Object.entries(data)
            .map(
              ([field, value]) => {
                const message =
                  Array.isArray(value)
                    ? value.join(", ")
                    : typeof value ===
                      "object"
                    ? JSON.stringify(
                        value
                      )
                    : value;

                return `${field}: ${message}`;
              }
            )
            .join(" | ");

        setError(
          messages ||
            "Failed to save proposal."
        );
      } else {
        setError(
          "Failed to save proposal."
        );
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="proposal-form-page">
        <div className="proposal-form-loading">
          Loading proposal form...
        </div>
      </div>
    );
  }

  return (
    <div className="proposal-form-page">
      <div className="proposal-form-header">
        <div>
          <Link
            to="/proposals"
            className="proposal-form-back"
          >
            ← Back to Proposals
          </Link>

          <h1>
            {isEditMode
              ? "Edit Proposal"
              : "New Proposal"}
          </h1>

          <p>
            {isEditMode
              ? "Update proposal information and pricing."
              : "Create a new client proposal."}
          </p>
        </div>
      </div>

      {error && (
        <div className="proposal-form-alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <section className="proposal-form-card">
          <div className="proposal-form-card-header">
            <h2>Basic Information</h2>
          </div>

          <div className="proposal-form-grid">
            <div className="proposal-form-group">
              <label htmlFor="proposal_number">
                Proposal Number *
              </label>

              <input
                id="proposal_number"
                name="proposal_number"
                type="text"
                value={
                  form.proposal_number
                }
                onChange={handleChange}
                placeholder="PRO-002"
                required
              />
            </div>

            <div className="proposal-form-group">
              <label htmlFor="status">
                Status
              </label>

              <select
                id="status"
                name="status"
                value={form.status}
                onChange={handleChange}
              >
                {STATUS_OPTIONS.map(
                  (option) => (
                    <option
                      key={
                        option.value
                      }
                      value={
                        option.value
                      }
                    >
                      {option.label}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="proposal-form-group">
              <label htmlFor="client">
                Client *
              </label>

              <select
                id="client"
                name="client"
                value={form.client}
                onChange={handleChange}
                required
              >
                <option value="">
                  Select client
                </option>

                {clients.map(
                  (client) => (
                    <option
                      key={client.id}
                      value={client.id}
                    >
                      {client.name}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="proposal-form-group">
              <label htmlFor="project">
                Project
              </label>

              <select
                id="project"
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
                      {project.name}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="proposal-form-group">
              <label htmlFor="estimate">
                Estimate
              </label>

              <select
                id="estimate"
                name="estimate"
                value={form.estimate}
                onChange={handleChange}
              >
                <option value="">
                  No estimate
                </option>

                {filteredEstimates.map(
                  (estimate) => (
                    <option
                      key={estimate.id}
                      value={estimate.id}
                    >
                      {
                        estimate.estimate_number
                      }
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="proposal-form-group">
              <label htmlFor="issue_date">
                Issue Date *
              </label>

              <input
                id="issue_date"
                name="issue_date"
                type="date"
                value={
                  form.issue_date
                }
                onChange={handleChange}
                required
              />
            </div>

            <div className="proposal-form-group">
              <label htmlFor="expiry_date">
                Expiry Date
              </label>

              <input
                id="expiry_date"
                name="expiry_date"
                type="date"
                value={
                  form.expiry_date
                }
                onChange={handleChange}
              />
            </div>
          </div>
        </section>

        <section className="proposal-form-card">
          <div className="proposal-form-card-header proposal-items-header">
            <div>
              <h2>Proposal Items</h2>

              <p>
                Add the services or
                products included in
                this proposal.
              </p>
            </div>

            <button
              type="button"
              className="proposal-add-item-button"
              onClick={addItem}
            >
              + Add Item
            </button>
          </div>

          <div className="proposal-form-items">
            {items.map(
              (item, index) => (
                <div
                  className="proposal-item-row"
                  key={index}
                >
                  <div className="proposal-item-number">
                    {index + 1}
                  </div>

                  <div className="proposal-form-group proposal-item-description">
                    <label>
                      Description
                    </label>

                    <input
                      type="text"
                      value={
                        item.description
                      }
                      onChange={(
                        event
                      ) =>
                        handleItemChange(
                          index,
                          "description",
                          event.target
                            .value
                        )
                      }
                      placeholder="e.g. UI/UX Design"
                    />
                  </div>

                  <div className="proposal-form-group proposal-item-quantity">
                    <label>
                      Quantity
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={
                        item.quantity
                      }
                      onChange={(
                        event
                      ) =>
                        handleItemChange(
                          index,
                          "quantity",
                          event.target
                            .value
                        )
                      }
                    />
                  </div>

                  <div className="proposal-form-group proposal-item-price">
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
                      onChange={(
                        event
                      ) =>
                        handleItemChange(
                          index,
                          "unit_price",
                          event.target
                            .value
                        )
                      }
                    />
                  </div>

                  <div className="proposal-item-amount">
                    <span>
                      Amount
                    </span>

                    <strong>
                      ₹
                      {formatCurrency(
                        (Number(
                          item.quantity
                        ) || 0) *
                          (Number(
                            item.unit_price
                          ) || 0)
                      )}
                    </strong>
                  </div>

                  <button
                    type="button"
                    className="proposal-remove-item"
                    onClick={() =>
                      removeItem(
                        index
                      )
                    }
                    title="Remove item"
                  >
                    ×
                  </button>
                </div>
              )
            )}
          </div>
        </section>

        <section className="proposal-form-card">
          <div className="proposal-form-card-header">
            <h2>Pricing</h2>
          </div>

          <div className="proposal-pricing-layout">
            <div className="proposal-pricing-fields">
              <div className="proposal-form-group">
                <label htmlFor="discount">
                  Discount
                </label>

                <input
                  id="discount"
                  name="discount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={
                    form.discount
                  }
                  onChange={handleChange}
                />
              </div>

              <div className="proposal-form-group">
                <label htmlFor="tax">
                  Tax
                </label>

                <input
                  id="tax"
                  name="tax"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.tax}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="proposal-summary">
              <div className="proposal-summary-row">
                <span>
                  Subtotal
                </span>

                <strong>
                  ₹
                  {formatCurrency(
                    subtotal
                  )}
                </strong>
              </div>

              <div className="proposal-summary-row">
                <span>
                  Discount
                </span>

                <strong>
                  ₹
                  {formatCurrency(
                    discount
                  )}
                </strong>
              </div>

              <div className="proposal-summary-row">
                <span>
                  Tax
                </span>

                <strong>
                  ₹
                  {formatCurrency(
                    tax
                  )}
                </strong>
              </div>

              <div className="proposal-summary-total">
                <span>
                  Total
                </span>

                <strong>
                  ₹
                  {formatCurrency(
                    total
                  )}
                </strong>
              </div>
            </div>
          </div>
        </section>

        <section className="proposal-form-card">
          <div className="proposal-form-card-header">
            <h2>
              Additional Information
            </h2>
          </div>

          <div className="proposal-form-textarea-grid">
            <div className="proposal-form-group">
              <label htmlFor="notes">
                Notes
              </label>

              <textarea
                id="notes"
                name="notes"
                rows="5"
                value={form.notes}
                onChange={handleChange}
                placeholder="Add notes for the client..."
              />
            </div>

            <div className="proposal-form-group">
              <label htmlFor="terms">
                Terms & Conditions
              </label>

              <textarea
                id="terms"
                name="terms"
                rows="5"
                value={form.terms}
                onChange={handleChange}
                placeholder="Add proposal terms and conditions..."
              />
            </div>
          </div>
        </section>

        <div className="proposal-form-actions">
          <Link
            to={
              isEditMode
                ? `/proposals/${id}`
                : "/proposals"
            }
            className="proposal-cancel-button"
          >
            Cancel
          </Link>

          <button
            type="submit"
            className="proposal-save-button"
            disabled={saving}
          >
            {saving
              ? "Saving..."
              : isEditMode
              ? "Update Proposal"
              : "Create Proposal"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default ProposalForm;