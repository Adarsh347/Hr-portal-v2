import { useEffect, useState } from "react";
import api from "../services/api";
import "./Clients.css";

function Clients() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);

  const [expandedClientId, setExpandedClientId] = useState(null);
  const [clientProjects, setClientProjects] = useState({});
  const [projectsLoading, setProjectsLoading] = useState(false);

  const [form, setForm] = useState({
    name: "",
    company: "",
    email: "",
    phone: "",
    address: "",
    is_active: true,
  });

  const loadClients = async () => {
    try {
      const response = await api.get("projects/clients/");
      setClients(response.data);
    } catch (error) {
      console.error("Load clients error:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const resetForm = () => {
    setForm({
      name: "",
      company: "",
      email: "",
      phone: "",
      address: "",
      is_active: true,
    });
    setEditingId(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      if (editingId) {
        await api.put(`projects/clients/${editingId}/`, form);
      } else {
        await api.post("projects/clients/", form);
      }

      resetForm();
      await loadClients();
    } catch (error) {
      console.error("Save client error:", error);
      alert("Unable to save client.");
    }
  };

  const handleEdit = (client) => {
    setEditingId(client.id);

    setForm({
      name: client.name || "",
      company: client.company || "",
      email: client.email || "",
      phone: client.phone || "",
      address: client.address || "",
      is_active: client.is_active,
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const handleToggleStatus = async (client) => {
    try {
      await api.patch(`projects/clients/${client.id}/`, {
        is_active: !client.is_active,
      });

      await loadClients();
    } catch (error) {
      console.error("Update client status error:", error);
      alert("Unable to update client status.");
    }
  };

  const handleViewProjects = async (client) => {
    if (expandedClientId === client.id) {
      setExpandedClientId(null);
      return;
    }

    setExpandedClientId(client.id);

    // Use already-loaded projects if available.
    if (clientProjects[client.id]) {
      return;
    }

    try {
      setProjectsLoading(true);

      const response = await api.get(
        `projects/clients/${client.id}/projects/`
      );

      setClientProjects((prev) => ({
        ...prev,
        [client.id]: response.data,
      }));
    } catch (error) {
      console.error("Load client projects error:", error);
      alert("Unable to load client projects.");
    } finally {
      setProjectsLoading(false);
    }
  };

  if (loading) {
    return <div className="clients-page">Loading clients...</div>;
  }

  return (
    <div className="clients-page">
      <div className="clients-header">
        <div>
          <h1>Clients</h1>
          <p>Manage your project clients and their details.</p>
        </div>
      </div>

      <div className="client-form-card">
        <h2>{editingId ? "Edit Client" : "Add Client"}</h2>

        <form onSubmit={handleSubmit}>
          <div className="client-form-grid">
            <div className="form-group">
              <label>Name</label>
              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                placeholder="Contact name"
              />
            </div>

            <div className="form-group">
              <label>Company</label>
              <input
                type="text"
                name="company"
                value={form.company}
                onChange={handleChange}
                placeholder="Company name"
              />
            </div>

            <div className="form-group">
              <label>Email</label>
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="client@example.com"
              />
            </div>

            <div className="form-group">
              <label>Phone</label>
              <input
                type="text"
                name="phone"
                value={form.phone}
                onChange={handleChange}
                placeholder="Phone number"
              />
            </div>

            <div className="form-group client-address">
              <label>Address</label>
              <textarea
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="Client address"
                rows="3"
              />
            </div>

            <div className="client-active-field">
              <label>
                <input
                  type="checkbox"
                  name="is_active"
                  checked={form.is_active}
                  onChange={handleChange}
                />
                Active client
              </label>
            </div>
          </div>

          <div className="client-form-actions">
            <button type="submit" className="primary-btn">
              {editingId ? "Update Client" : "Add Client"}
            </button>

            {editingId && (
              <button
                type="button"
                className="secondary-btn"
                onClick={resetForm}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="clients-list-card">
        <div className="clients-list-header">
          <h2>All Clients</h2>
          <span>{clients.length} clients</span>
        </div>

        {clients.length === 0 ? (
          <div className="empty-clients">
            No clients found.
          </div>
        ) : (
          <div className="clients-table-wrapper">
            <table className="clients-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Contact</th>
                  <th>Phone</th>
                  <th>Projects</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {clients.map((client) => (
                  <>
                    <tr key={client.id}>
                      <td>
                        <strong>
                          {client.company || client.name}
                        </strong>

                        {client.company && (
                          <small>{client.name}</small>
                        )}
                      </td>

                      <td>{client.email || "-"}</td>

                      <td>{client.phone || "-"}</td>

                      <td>
                        <div className="client-project-actions">
                          <span className="project-count">
                            {client.project_count || 0}
                          </span>

                          {client.project_count > 0 && (
                            <button
                              type="button"
                              className="view-projects-btn"
                              onClick={() =>
                                handleViewProjects(client)
                              }
                            >
                              {expandedClientId === client.id
                                ? "Hide"
                                : "View"}
                            </button>
                          )}
                        </div>
                      </td>

                      <td>
                        <button
                          type="button"
                          className={`status-badge ${
                            client.is_active
                              ? "status-active"
                              : "status-inactive"
                          }`}
                          onClick={() =>
                            handleToggleStatus(client)
                          }
                        >
                          {client.is_active
                            ? "Active"
                            : "Inactive"}
                        </button>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="edit-btn"
                          onClick={() => handleEdit(client)}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>

                    {expandedClientId === client.id && (
                      <tr key={`${client.id}-projects`}>
                        <td colSpan="6">
                          <div className="client-projects-panel">
                            <div className="client-projects-header">
                              <h3>
                                Projects for{" "}
                                {client.company ||
                                  client.name}
                              </h3>
                            </div>

                            {projectsLoading &&
                            !clientProjects[client.id] ? (
                              <p>Loading projects...</p>
                            ) : !clientProjects[client.id] ||
                              clientProjects[client.id].length ===
                                0 ? (
                              <p>No projects found.</p>
                            ) : (
                              <div className="client-projects-list">
                                {clientProjects[client.id].map(
                                  (project) => (
                                    <div
                                      className="client-project-item"
                                      key={project.id}
                                    >
                                      <div>
                                        <strong
                                          className="client-project-link"
                                          onClick={() =>
                                            window.location.href = `/projects/${project.id}`
                                          }
                                        >
                                          {project.name}
                                        </strong>
                                        <span>
                                          {project.code}
                                        </span>
                                      </div>

                                      <div className="client-project-meta">
                                        <span>
                                          {project.status}
                                        </span>

                                        <span>
                                          {project.progress}%
                                        </span>
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default Clients;