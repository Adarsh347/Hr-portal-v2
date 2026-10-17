import { useEffect, useState } from "react";
import api from "../services/api";
import UpcomingEvents from "../components/UpcomingEvents";

function ClientDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const response = await api.get("dashboard/client/");
        setDashboard(response.data);
      } catch (err) {
        console.error("Client dashboard error:", err);
        setError(
          err.response?.data?.message ||
          "Unable to load client dashboard."
        );
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, []);

  if (loading) {
    return <div style={{ padding: "24px" }}>Loading dashboard...</div>;
  }

  if (error) {
    return (
      <div style={{ padding: "24px", color: "crimson" }}>
        {error}
      </div>
    );
  }

  const client = dashboard?.client;
  const projects = dashboard?.projects || [];

  return (
    <div style={{ padding: "24px" }}>
      <h1>Client Dashboard</h1>

      <UpcomingEvents />

      {client && (
        <div
          style={{
            marginTop: "20px",
            padding: "20px",
            border: "1px solid #ddd",
            borderRadius: "10px",
          }}
        >
          <h2>{client.name}</h2>

          {client.company && <p>Company: {client.company}</p>}
          {client.email && <p>Email: {client.email}</p>}
          {client.phone && <p>Phone: {client.phone}</p>}
          {client.address && <p>Address: {client.address}</p>}
        </div>
      )}

      <div style={{ marginTop: "30px" }}>
        <h2>My Projects</h2>

        {projects.length === 0 ? (
          <p>No projects assigned yet.</p>
        ) : (
          <div>
            {projects.map((project) => (
              <div
                key={project.id}
                style={{
                  marginTop: "15px",
                  padding: "20px",
                  border: "1px solid #ddd",
                  borderRadius: "10px",
                }}
              >
                <h3>{project.name}</h3>

                {project.code && <p>Code: {project.code}</p>}

                <p>Status: {project.status}</p>

                <p>Progress: {project.progress}%</p>

                {project.deadline && (
                  <p>Deadline: {project.deadline}</p>
                )}

                <p>Budget: ₹{project.budget}</p>

                {project.description && (
                  <p>{project.description}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default ClientDashboard;
