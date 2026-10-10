import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../services/api";
import "./ContractForm.css";

const STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "ACTIVE", label: "Active" },
  { value: "COMPLETED", label: "Completed" },
  { value: "TERMINATED", label: "Terminated" },
  { value: "EXPIRED", label: "Expired" },
];

function ContractForm() {
  const navigate = useNavigate();

  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    title: "",
    client: "",
    project: "",
    proposal: "",
    status: "DRAFT",
    start_date: new Date().toISOString().split("T")[0],
    end_date: "",
    value: "0",
    terms: "",
    notes: "",
  });

  useEffect(() => {
    const loadOptions = async () => {
      try {
        setLoading(true);
        setError("");

        const [clientResponse, projectResponse, proposalResponse] =
          await Promise.all([
            api.get("projects/clients/"),
            api.get("projects/"),
            api.get("proposals/"),
          ]);

        const getList = (response) =>
          response.data.results || response.data;

        setClients(getList(clientResponse));
        setProjects(getList(projectResponse));
        setProposals(getList(proposalResponse));
      } catch (err) {
        console.error("Contract form loading error:", err);
        setError(
          err.response?.data?.detail ||
            "Unable to load clients, projects, and proposals."
        );
      } finally {
        setLoading(false);
      }
    };

    loadOptions();
  }, []);

  const filteredProjects = useMemo(
    () =>
      projects.filter(
        (project) =>
          !form.client || String(project.client) === String(form.client)
      ),
    [projects, form.client]
  );

  const filteredProposals = useMemo(
    () =>
      proposals.filter(
        (proposal) =>
          !form.client || String(proposal.client) === String(form.client)
      ),
    [proposals, form.client]
  );

  const handleChange = (event) => {
    const { name, value } = event.target;

    if (name === "client") {
      setForm((current) => ({
        ...current,
        client: value,
        project: "",
        proposal: "",
      }));
      return;
    }

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload = {
        ...form,
        client: Number(form.client),
        project: form.project ? Number(form.project) : null,
        proposal: form.proposal ? Number(form.proposal) : null,
        end_date: form.end_date || null,
        value: form.value || "0",
      };

      const response = await api.post("contracts/", payload);
      navigate(`/contracts/${response.data.id}`);
    } catch (err) {
      console.error("Create contract error:", err);

      const data = err.response?.data;
      if (data && typeof data === "object") {
        const messages = Object.entries(data)
          .map(([field, value]) => {
            const detail = Array.isArray(value) ? value.join(" ") : value;
            return `${field}: ${
              typeof detail === "string" ? detail : JSON.stringify(detail)
            }`;
          })
          .join(" ");

        setError(messages || "Unable to create contract.");
      } else {
        setError("Unable to create contract. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="contract-form-page">Loading contract form...</div>;
  }

  return (
    <div className="contract-form-page">
      <div className="contract-form-header">
        <div>
          <h1>Create Contract</h1>
          <p>Record an agreement with a client.</p>
        </div>
        <Link to="/contracts" className="secondary-button">
          Back to Contracts
        </Link>
      </div>

      {error && <div className="contract-form-error">{error}</div>}

      <form className="contract-form-card" onSubmit={handleSubmit}>
        <div className="contract-form-grid">
          <div className="contract-field contract-field-wide">
            <label htmlFor="title">Contract title *</label>
            <input
              id="title"
              name="title"
              value={form.title}
              onChange={handleChange}
              required
              maxLength={255}
            />
          </div>

          <div className="contract-field">
            <label htmlFor="client">Client *</label>
            <select
              id="client"
              name="client"
              value={form.client}
              onChange={handleChange}
              required
            >
              <option value="">Select client</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.company || client.name}
                </option>
              ))}
            </select>
          </div>

          <div className="contract-field">
            <label htmlFor="status">Status</label>
            <select
              id="status"
              name="status"
              value={form.status}
              onChange={handleChange}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="contract-field">
            <label htmlFor="project">Related project</label>
            <select
              id="project"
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
          </div>

          <div className="contract-field">
            <label htmlFor="proposal">Related proposal</label>
            <select
              id="proposal"
              name="proposal"
              value={form.proposal}
              onChange={handleChange}
            >
              <option value="">No proposal</option>
              {filteredProposals.map((proposal) => (
                <option key={proposal.id} value={proposal.id}>
                  {proposal.proposal_number
                    ? `${proposal.proposal_number} - ${proposal.title || "Proposal"}`
                    : proposal.title || `Proposal #${proposal.id}`}
                </option>
              ))}
            </select>
          </div>

          <div className="contract-field">
            <label htmlFor="start_date">Start date *</label>
            <input
              id="start_date"
              type="date"
              name="start_date"
              value={form.start_date}
              onChange={handleChange}
              required
            />
          </div>

          <div className="contract-field">
            <label htmlFor="end_date">End date</label>
            <input
              id="end_date"
              type="date"
              name="end_date"
              value={form.end_date}
              onChange={handleChange}
              min={form.start_date}
            />
          </div>

          <div className="contract-field">
            <label htmlFor="value">Contract value *</label>
            <input
              id="value"
              type="number"
              name="value"
              min="0"
              step="0.01"
              value={form.value}
              onChange={handleChange}
              required
            />
          </div>

          <div className="contract-field contract-field-wide">
            <label htmlFor="terms">Contract terms</label>
            <textarea
              id="terms"
              name="terms"
              rows="5"
              value={form.terms}
              onChange={handleChange}
              placeholder="Payment terms, deliverables, conditions..."
            />
          </div>

          <div className="contract-field contract-field-wide">
            <label htmlFor="notes">Internal notes</label>
            <textarea
              id="notes"
              name="notes"
              rows="4"
              value={form.notes}
              onChange={handleChange}
              placeholder="Notes for internal staff..."
            />
          </div>
        </div>

        <div className="contract-form-actions">
          <Link to="/contracts" className="secondary-button">
            Cancel
          </Link>
          <button type="submit" className="primary-button" disabled={saving}>
            {saving ? "Creating..." : "Create Contract"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default ContractForm;
