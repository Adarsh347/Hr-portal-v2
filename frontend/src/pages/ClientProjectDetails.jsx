import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";

function ClientProjectDetails() {
  const { id } = useParams();

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadProject = async () => {
      try {
        const response = await api.get("dashboard/client/");
        const projects = response.data.projects || [];

        const foundProject = projects.find(
          (item) => String(item.id) === String(id)
        );

        if (!foundProject) {
          setError("Project not found.");
          return;
        }

        setProject(foundProject);
      } catch (err) {
        console.error("Client project details error:", err);

        setError(
          err.response?.data?.message ||
            "Unable to load project details."
        );
      } finally {
        setLoading(false);
      }
    };

    loadProject();
  }, [id]);

  if (loading) {
    return (
      <div style={{ padding: "24px" }}>
        Loading project...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: "24px" }}>
        <p style={{ color: "crimson" }}>{error}</p>

        <Link to="/client-projects">
          ← Back to My Projects
        </Link>
      </div>
    );
  }

  return (
    <div style={{ padding: "24px" }}>
      <Link
        to="/client-projects"
        style={{
          textDecoration: "none",
          display: "inline-block",
          marginBottom: "20px",
        }}
      >
        ← Back to My Projects
      </Link>

      <div
        style={{
          background: "#fff",
          border: "1px solid #ddd",
          borderRadius: "12px",
          padding: "28px",
        }}
      >
        <h1>{project.name}</h1>

        {project.code && (
          <p style={{ color: "#777" }}>
            Project Code: {project.code}
          </p>
        )}

        <hr
          style={{
            margin: "24px 0",
            border: 0,
            borderTop: "1px solid #eee",
          }}
        />

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "20px",
          }}
        >
          <div>
            <strong>Status</strong>
            <p>{project.status}</p>
          </div>

          <div>
            <strong>Progress</strong>
            <p>{project.progress}%</p>
          </div>

          <div>
            <strong>Start Date</strong>
            <p>{project.start_date || "Not specified"}</p>
          </div>

          <div>
            <strong>Deadline</strong>
            <p>{project.deadline || "Not specified"}</p>
          </div>

          <div>
            <strong>Budget</strong>
            <p>₹{project.budget}</p>
          </div>
        </div>

        <div style={{ marginTop: "30px" }}>
          <h2>Description</h2>

          <p style={{ color: "#555", lineHeight: "1.6" }}>
            {project.description ||
              "No project description provided."}
          </p>
        </div>
      </div>
    </div>
  );
}

export default ClientProjectDetails;
