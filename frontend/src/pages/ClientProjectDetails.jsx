import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Star } from "lucide-react";
import api from "../services/api";

function ClientProjectDetails() {
  const { id } = useParams();

  const [project, setProject] = useState(null);
  const [feedback, setFeedback] = useState([]);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const [loading, setLoading] = useState(true);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const loadProject = async () => {
      try {
        const response = await api.get("dashboard/client/");

        const foundProject = response.data.projects.find(
          (item) => String(item.id) === String(id)
        );

        if (!foundProject) {
          setError("Project not found.");
          return;
        }

        setProject(foundProject);
      } catch (err) {
        console.error("Client project error:", err);

        setError(
          err.response?.data?.detail ||
            err.response?.data?.message ||
            "Unable to load project."
        );
      } finally {
        setLoading(false);
      }
    };

    loadProject();
  }, [id]);

  useEffect(() => {
    const loadFeedback = async () => {
      setFeedbackLoading(true);
      setFeedbackError("");

      try {
        const response = await api.get(
          `projects/client-feedback/?project=${id}`
        );

        setFeedback(response.data);
      } catch (err) {
        console.error("Project feedback error:", err);

        setFeedbackError(
          err.response?.data?.detail ||
            err.response?.data?.message ||
            "Unable to load feedback."
        );
      } finally {
        setFeedbackLoading(false);
      }
    };

    loadFeedback();
  }, [id]);

  const handleSubmitFeedback = async (event) => {
    event.preventDefault();

    setSubmitting(true);
    setFeedbackError("");
    setSuccess("");

    try {
      const response = await api.post("projects/client-feedback/", {
        project: Number(id),
        rating: Number(rating),
        comment,
      });

      setFeedback((current) => [response.data, ...current]);

      setComment("");
      setRating(5);

      setSuccess("Your feedback has been submitted successfully.");
    } catch (err) {
      console.error("Submit feedback error:", err);

      setFeedbackError(
        err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to submit feedback."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: "24px" }}>
        Loading project...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: "24px", color: "crimson" }}>
        {error}
      </div>
    );
  }

  if (!project) {
    return (
      <div style={{ padding: "24px" }}>
        Project not found.
      </div>
    );
  }

  return (
    <div style={{ padding: "24px" }}>

      {/* Back */}
      <div style={{ marginBottom: "20px" }}>
        <Link to="/client-projects">
          ← Back to Projects
        </Link>
      </div>

      {/* Project Details */}
      <div
        style={{
          padding: "24px",
          border: "1px solid #ddd",
          borderRadius: "10px",
          marginBottom: "30px",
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
            <h1>{project.name}</h1>

            {project.code && (
              <p>
                <strong>Code:</strong> {project.code}
              </p>
            )}

            {project.description && (
              <p>
                <strong>Description:</strong>{" "}
                {project.description}
              </p>
            )}

            <p>
              <strong>Status:</strong> {project.status}
            </p>

            {project.start_date && (
              <p>
                <strong>Start Date:</strong>{" "}
                {project.start_date}
              </p>
            )}

            {project.deadline && (
              <p>
                <strong>Deadline:</strong>{" "}
                {project.deadline}
              </p>
            )}

            {project.budget && (
              <p>
                <strong>Budget:</strong> ₹{project.budget}
              </p>
            )}
          </div>

          <div
            style={{
              minWidth: "180px",
              textAlign: "right",
            }}
          >
            <p>Project Progress</p>

            <h2>
              {project.progress ?? 0}%
            </h2>

            <div
              style={{
                width: "100%",
                height: "10px",
                background: "#eee",
                borderRadius: "5px",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${project.progress ?? 0}%`,
                  height: "100%",
                  background: "var(--color-accent)",
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Feedback */}
      <div
        style={{
          padding: "24px",
          border: "1px solid #ddd",
          borderRadius: "10px",
          marginBottom: "30px",
        }}
      >
        <h2>Project Feedback</h2>

        <p style={{ color: "#666" }}>
          Share your experience or feedback about this project.
        </p>

        {feedbackError && (
          <div
            style={{
              padding: "12px",
              marginBottom: "15px",
              color: "crimson",
              background: "#fff1f2",
              borderRadius: "6px",
            }}
          >
            {feedbackError}
          </div>
        )}

        {success && (
          <div
            style={{
              padding: "12px",
              marginBottom: "15px",
              color: "green",
              background: "#f0fdf4",
              borderRadius: "6px",
            }}
          >
            {success}
          </div>
        )}

        {/* Feedback Form */}
                {feedback.length > 0 ? (
          <div
            style={{
              padding: "15px",
              background: "#f8f9fa",
              borderRadius: "8px",
              marginTop: "15px",
            }}
          >
            <strong>Feedback already submitted</strong>
          
            <p style={{ marginBottom: 0, color: "#666" }}>
              You have already submitted feedback for this project.
              Thank you for sharing your experience.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmitFeedback}>
          
            <div style={{ marginBottom: "15px" }}>
              <label
                htmlFor="rating"
                style={{
                  display: "block",
                  marginBottom: "6px",
                  fontWeight: "600",
                }}
              >
                Rating
              </label>
              
              <select
                id="rating"
                value={rating}
                onChange={(event) =>
                  setRating(event.target.value)
                }
                style={{
                  padding: "10px",
                  border: "1px solid #ccc",
                  borderRadius: "6px",
                  width: "100%",
                  maxWidth: "300px",
                }}
              >
                <option value="5">Excellent (5/5)</option>
                <option value="4">Good (4/5)</option>
                <option value="3">Average (3/5)</option>
                <option value="2">Poor (2/5)</option>
                <option value="1">Very Poor (1/5)</option>
              </select>
            </div>
              
            <div style={{ marginBottom: "15px" }}>
              <label
                htmlFor="comment"
                style={{
                  display: "block",
                  marginBottom: "6px",
                  fontWeight: "600",
                }}
              >
                Your Feedback
              </label>
              
              <textarea
                id="comment"
                value={comment}
                onChange={(event) =>
                  setComment(event.target.value)
                }
                placeholder="Write your feedback..."
                rows={5}
                required
                style={{
                  width: "100%",
                  padding: "12px",
                  border: "1px solid #ccc",
                  borderRadius: "6px",
                  resize: "vertical",
                  boxSizing: "border-box",
                }}
              />
            </div>
              
            <button
              type="submit"
              disabled={submitting || !comment.trim()}
              style={{
                padding: "10px 18px",
                border: "none",
                borderRadius: "6px",
                cursor: submitting
                  ? "not-allowed"
                  : "pointer",
              }}
            >
              {submitting
                ? "Submitting..."
                : "Submit Feedback"}
            </button>
              
          </form>
        )}
      </div>

      {/* Previous Feedback */}
      <div
        style={{
          padding: "24px",
          border: "1px solid #ddd",
          borderRadius: "10px",
        }}
      >
        <h2>Previous Feedback</h2>

        {feedbackLoading ? (
          <p>Loading feedback...</p>
        ) : feedback.length === 0 ? (
          <p style={{ color: "#666" }}>
            No feedback has been submitted yet.
          </p>
        ) : (
          feedback.map((item) => (
            <div
              key={item.id}
              style={{
                padding: "18px 0",
                borderBottom: "1px solid #eee",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "15px",
                }}
              >
                <strong>
                  {item.client_name}
                </strong>

                {item.rating ? (
                  <span className="feedback-rating" aria-label={`Rating ${item.rating} out of 5`}>
                    <Star size={14} fill="currentColor" aria-hidden="true" />
                    {item.rating}/5
                  </span>
                ) : (
                  <span>Not rated</span>
                )}
              </div>

              <p style={{ marginTop: "10px" }}>
                {item.comment}
              </p>

              <small style={{ color: "#777" }}>
                {new Date(
                  item.created_at
                ).toLocaleString()}
              </small>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default ClientProjectDetails;
