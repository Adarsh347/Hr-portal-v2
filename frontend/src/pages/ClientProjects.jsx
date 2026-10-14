import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FolderKanban } from "lucide-react";
import api from "../services/api";

function ClientProjects() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadProjects = async () => {
      try {
        const response = await api.get("dashboard/client/");
        setProjects(response.data.projects || []);
      } catch (err) {
        console.error("Client projects error:", err);
        setError(
          err.response?.data?.message ||
            "Unable to load your projects."
        );
      } finally {
        setLoading(false);
      }
    };

    loadProjects();
  }, []);

  if (loading) {
    return <div style={{ padding: "24px" }}>Loading projects...</div>;
  }

  if (error) {
    return (
      <div style={{ padding: "24px", color: "crimson" }}>
        {error}
      </div>
    );
  }

  return (
    <div style={{ padding: "24px" }}>
      <h1>My Projects</h1>

      <p style={{ color: "#666", marginTop: "8px" }}>
        View the projects assigned to your account.
      </p>

      {projects.length === 0 ? (
        <div
          style={{
            marginTop: "30px",
            padding: "40px",
            border: "1px solid #ddd",
            borderRadius: "12px",
            textAlign: "center",
          }}
        >
          <FolderKanban size={26} strokeWidth={1.6} aria-hidden="true" />

          <h2>No projects yet</h2>

          <p style={{ color: "#666" }}>
            Projects assigned to you will appear here.
          </p>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "20px",
            marginTop: "25px",
          }}
        >
          {projects.map((project) => (
            <div
              key={project.id}
              style={{
                padding: "22px",
                border: "1px solid #ddd",
                borderRadius: "12px",
                background: "#fff",
              }}
            >
              <h2>{project.name}</h2>

              {project.code && (
                <p style={{ color: "#777" }}>
                  {project.code}
                </p>
              )}

              <p>
                <strong>Status:</strong>{" "}
                {project.status}
              </p>

              <p>
                <strong>Progress:</strong>{" "}
                {project.progress}%
              </p>

              {project.deadline && (
                <p>
                  <strong>Deadline:</strong>{" "}
                  {project.deadline}
                </p>
              )}

              <p>
                <strong>Budget:</strong> ₹
                {project.budget}
              </p>

              {project.description && (
                <p style={{ color: "#555" }}>
                  {project.description}
                </p>
              )}

              <Link
                to={`/client-projects/${project.id}`}
                style={{
                  display: "inline-block",
                  marginTop: "12px",
                  textDecoration: "none",
                }}
              >
                View Project →
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ClientProjects;
