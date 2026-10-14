import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import api from "../services/api";

function ProjectFeedback() {
  const [feedback, setFeedback] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [projectFilter, setProjectFilter] = useState("");

  const loadFeedback = async (projectId = "") => {
    setLoading(true);
    setError("");

    try {
      const url = projectId
        ? `projects/feedback/?project=${projectId}`
        : "projects/feedback/";

      const response = await api.get(url);
      setFeedback(response.data);
    } catch (err) {
      console.error("Feedback error:", err);

      setError(
        err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to load project feedback."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeedback();
  }, []);

  const handleFilter = (event) => {
    const value = event.target.value;
    setProjectFilter(value);
    loadFeedback(value);
  };

  const ratedFeedback = feedback.filter(
    (item) => item.rating !== null && item.rating !== undefined
  );
  const averageRating =
    ratedFeedback.length > 0
      ? (
          ratedFeedback.reduce(
            (sum, item) => sum + Number(item.rating),
            0
          ) / ratedFeedback.length
        ).toFixed(1)
      : "0.0";

  return (
    <div style={{ padding: "24px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "20px",
          marginBottom: "24px",
        }}
      >
        <div>
          <h1>Project Feedback</h1>
          <p style={{ color: "#666" }}>
            Review feedback submitted by clients for their projects.
          </p>
        </div>

        <div
          style={{
            padding: "15px 20px",
            border: "1px solid #ddd",
            borderRadius: "10px",
            textAlign: "center",
            minWidth: "120px",
          }}
        >
          <div style={{ fontSize: "13px", color: "#666" }}>
            Average Rating
          </div>

          <div
            style={{
              fontSize: "24px",
              fontWeight: "bold",
              marginTop: "4px",
            }}
          >
            <span className="feedback-rating">
              <Star size={16} fill="currentColor" aria-hidden="true" /> {averageRating}
            </span>
          </div>
        </div>
      </div>

      <div
        style={{
          marginBottom: "24px",
          padding: "15px",
          border: "1px solid #ddd",
          borderRadius: "10px",
        }}
      >
        <label
          htmlFor="project-filter"
          style={{
            display: "block",
            marginBottom: "8px",
            fontWeight: "600",
          }}
        >
          Filter by Project ID
        </label>

        <input
          id="project-filter"
          type="number"
          value={projectFilter}
          onChange={handleFilter}
          placeholder="Enter project ID"
          style={{
            padding: "10px",
            width: "250px",
            maxWidth: "100%",
            border: "1px solid #ccc",
            borderRadius: "6px",
          }}
        />

        {projectFilter && (
          <button
            type="button"
            onClick={() => {
              setProjectFilter("");
              loadFeedback();
            }}
            style={{
              marginLeft: "10px",
              padding: "10px 15px",
              border: "1px solid #ccc",
              borderRadius: "6px",
              cursor: "pointer",
            }}
          >
            Clear
          </button>
        )}
      </div>

      {loading && <p>Loading feedback...</p>}

      {!loading && error && (
        <div style={{ color: "crimson" }}>
          {error}
        </div>
      )}

      {!loading && !error && feedback.length === 0 && (
        <div
          style={{
            padding: "30px",
            border: "1px solid #ddd",
            borderRadius: "10px",
            textAlign: "center",
          }}
        >
          <h3>No feedback found</h3>
          <p style={{ color: "#666" }}>
            Client feedback will appear here when submitted.
          </p>
        </div>
      )}

      {!loading && !error && feedback.length > 0 && (
        <div>
          {feedback.map((item) => (
            <div
              key={item.id}
              style={{
                padding: "20px",
                marginBottom: "15px",
                border: "1px solid #ddd",
                borderRadius: "10px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: "20px",
                }}
              >
                <div>
                  <h3 style={{ marginTop: 0 }}>
                    {item.project_name}
                  </h3>

                  <p>
                    <strong>Client:</strong>{" "}
                    {item.client_name}
                  </p>

                  <p>
                    <strong>Rating:</strong>{" "}
                    {item.rating ? (
                      <span className="feedback-rating" aria-label={`Rating ${item.rating} out of 5`}>
                        <Star size={14} fill="currentColor" aria-hidden="true" />
                        {item.rating}/5
                      </span>
                    ) : (
                      "Not rated"
                    )}
                  </p>
                </div>

                <small style={{ color: "#777" }}>
                  {new Date(
                    item.created_at
                  ).toLocaleString()}
                </small>
              </div>

              <div
                style={{
                  marginTop: "15px",
                  padding: "15px",
                  background: "#f8f9fa",
                  borderRadius: "8px",
                }}
              >
                {item.comment}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ProjectFeedback;

