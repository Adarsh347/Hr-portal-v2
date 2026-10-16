import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";

const STATUS_LABELS = {
  TODO: "Pending",
  IN_PROGRESS: "Ongoing",
  REVIEW: "Review",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const STATUS_OPTIONS = [
  { value: "TODO", label: "Pending" },
  { value: "IN_PROGRESS", label: "Ongoing" },
  { value: "REVIEW", label: "Review" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

const STATUS_COLUMNS = [
  {
    key: "TODO",
    title: "Pending",
    accent: "#fef3c7",
    border: "#f59e0b",
  },
  {
    key: "IN_PROGRESS",
    title: "Ongoing",
    accent: "#dbeafe",
    border: "#3b82f6",
  },
  {
    key: "REVIEW",
    title: "Review",
    accent: "#f3e8ff",
    border: "#8b5cf6",
  },
  {
    key: "COMPLETED",
    title: "Completed",
    accent: "#dcfce7",
    border: "#22c55e",
  },
];

const PRIORITY_OPTIONS = [
  { value: "ALL", label: "All priorities" },
  { value: "LOW", label: "Low" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HIGH", label: "High" },
  { value: "URGENT", label: "Urgent" },
];

function formatDate(value) {
  if (!value) return "No date";

  return new Date(value).toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getPriorityTone(priority) {
  switch (priority) {
    case "URGENT":
      return { bg: "#fee2e2", color: "#b91c1c" };
    case "HIGH":
      return { bg: "#ffedd5", color: "#c2410c" };
    case "MEDIUM":
      return { bg: "#e0f2fe", color: "#075985" };
    case "LOW":
      return { bg: "#dcfce7", color: "#166534" };
    default:
      return { bg: "#f3f4f6", color: "#374151" };
  }
}

export default function EmployeeTasks() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");

  useEffect(() => {
    if (!user?.auth_user_id) {
      setLoading(false);
      return undefined;
    }

    let active = true;

    const loadTasks = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await api.get("projects/tasks/", {
          params: { assigned_to: user.auth_user_id },
        });

        if (active) {
          setTasks(response.data || []);
        }
      } catch (err) {
        console.error("Load employee tasks error:", err);
        if (active) {
          setError(
            err.response?.data?.detail ||
              "Unable to load your assigned tasks right now."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadTasks();

    return () => {
      active = false;
    };
  }, [user?.auth_user_id]);

  const summary = useMemo(() => {
    return {
      total: tasks.length,
      pending: tasks.filter((task) => task.status === "TODO").length,
      ongoing: tasks.filter((task) => task.status === "IN_PROGRESS").length,
      completed: tasks.filter((task) => task.status === "COMPLETED").length,
    };
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "PENDING" && task.status === "TODO") ||
        (statusFilter === "ONGOING" && task.status === "IN_PROGRESS") ||
        (statusFilter === "COMPLETED" && task.status === "COMPLETED") ||
        task.status === statusFilter;

      const matchesPriority =
        priorityFilter === "ALL" || task.priority === priorityFilter;

      return matchesStatus && matchesPriority;
    });
  }, [tasks, statusFilter, priorityFilter]);

  const boardColumns = STATUS_COLUMNS.map((column) => ({
    ...column,
    tasks: visibleTasks.filter((task) => task.status === column.key),
  }));

  const handleStatusChange = async (task, nextStatus) => {
    if (Number(task.assigned_to) !== Number(user?.auth_user_id)) {
      return;
    }

    try {
      setSavingId(task.id);
      setError("");

      const response = await api.patch(`projects/tasks/${task.id}/`, {
        status: nextStatus,
      });

      setTasks((current) =>
        current.map((item) =>
          item.id === task.id ? response.data : item
        )
      );
    } catch (err) {
      console.error("Update employee task status error:", err);
      setError(
        err.response?.data?.detail ||
          "Unable to update the task status. Please try again."
      );
    } finally {
      setSavingId(null);
    }
  };

  if (!user) {
    return null;
  }

  return (
    <div style={{ padding: "24px 28px 40px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          marginBottom: "20px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <div
            style={{
              fontSize: "12px",
              textTransform: "uppercase",
              letterSpacing: "0.12em",
              color: "#667085",
              marginBottom: "8px",
            }}
          >
            My work
          </div>
          <h1 style={{ margin: 0, fontSize: "2rem" }}>Tasks</h1>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {[
              { value: "ALL", label: "All" },
              { value: "PENDING", label: "Pending" },
              { value: "ONGOING", label: "Ongoing" },
              { value: "COMPLETED", label: "Completed" },
            ].map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setStatusFilter(filter.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "999px",
                  border: "1px solid #d0d5dd",
                  background: statusFilter === filter.value ? "#111827" : "#fff",
                  color: statusFilter === filter.value ? "#fff" : "#344054",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: "8px", color: "#344054", fontWeight: 600 }}>
            Priority
            <select
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
              style={{
                border: "1px solid #d0d5dd",
                borderRadius: "8px",
                padding: "8px 10px",
                background: "#fff",
                color: "#101828",
              }}
            >
              {PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "16px",
          marginBottom: "20px",
        }}
      >
        {[
          { label: "Total", value: summary.total },
          { label: "Pending", value: summary.pending },
          { label: "Ongoing", value: summary.ongoing },
          { label: "Completed", value: summary.completed },
        ].map((item) => (
          <div
            key={item.label}
            style={{
              background: "#fff",
              borderRadius: "12px",
              padding: "16px 18px",
              boxShadow: "0 1px 3px rgba(15, 23, 42, 0.08)",
            }}
          >
            <div style={{ color: "#667085", fontSize: "0.8rem" }}>{item.label}</div>
            <div style={{ fontSize: "1.7rem", fontWeight: 700, marginTop: "8px" }}>{item.value}</div>
          </div>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          style={{
            marginBottom: "18px",
            padding: "12px 14px",
            borderRadius: "8px",
            background: "#fff1f2",
            color: "#9f1239",
            border: "1px solid #fecdd3",
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div
          style={{
            background: "#fff",
            padding: "30px",
            borderRadius: "12px",
            boxShadow: "0 1px 3px rgba(15, 23, 42, 0.08)",
            textAlign: "center",
            color: "#475467",
          }}
        >
          Loading your tasks...
        </div>
      ) : visibleTasks.length === 0 ? (
        <div
          style={{
            background: "#fff",
            padding: "30px",
            borderRadius: "12px",
            boxShadow: "0 1px 3px rgba(15, 23, 42, 0.08)",
            textAlign: "center",
            color: "#475467",
          }}
        >
          No matching tasks found for your selected filters.
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "16px",
            alignItems: "start",
          }}
        >
          {boardColumns.map((column) => (
            <div
              key={column.key}
              style={{
                background: column.accent,
                border: `1px solid ${column.border}`,
                borderRadius: "14px",
                minHeight: "240px",
                padding: "12px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "12px",
                  padding: "4px 6px",
                }}
              >
                <strong style={{ color: "#1f2937" }}>{column.title}</strong>
                <span
                  style={{
                    minWidth: "28px",
                    background: "rgba(255,255,255,0.75)",
                    borderRadius: "999px",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "4px 8px",
                    fontSize: "0.8rem",
                    fontWeight: 700,
                    color: "#111827",
                  }}
                >
                  {column.tasks.length}
                </span>
              </div>

              <div style={{ display: "grid", gap: "10px" }}>
                {column.tasks.length === 0 ? (
                  <div
                    style={{
                      background: "rgba(255,255,255,0.45)",
                      border: "1px dashed rgba(31,41,55,0.18)",
                      borderRadius: "10px",
                      padding: "18px 12px",
                      textAlign: "center",
                      color: "#475467",
                      fontSize: "0.85rem",
                    }}
                  >
                    No tasks
                  </div>
                ) : (
                  column.tasks.map((task) => {
                    const isOwner = Number(task.assigned_to) === Number(user.auth_user_id);
                    const priorityTone = getPriorityTone(task.priority);

                    return (
                      <div
                        key={task.id}
                        style={{
                          background: "#fff",
                          borderRadius: "12px",
                          padding: "12px 12px 10px",
                          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.08)",
                          border: "1px solid rgba(148, 163, 184, 0.25)",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "8px",
                            marginBottom: "10px",
                          }}
                        >
                          <span
                            style={{
                              display: "inline-flex",
                              padding: "4px 8px",
                              borderRadius: "999px",
                              ...priorityTone,
                              fontWeight: 700,
                              fontSize: "0.72rem",
                              textTransform: "capitalize",
                            }}
                          >
                            {task.priority || "Medium"}
                          </span>
                          <span
                            style={{
                              fontSize: "0.72rem",
                              color: "#475467",
                              fontWeight: 600,
                            }}
                          >
                            {task.project_name || "Project"}
                          </span>
                        </div>

                        <h4 style={{ margin: "0 0 10px", fontSize: "1rem", lineHeight: 1.4 }}>
                          {task.title}
                        </h4>

                        {task.description ? (
                          <p style={{ margin: "0 0 12px", color: "#475467", fontSize: "0.86rem", lineHeight: 1.5 }}>
                            {task.description}
                          </p>
                        ) : (
                          <p style={{ margin: "0 0 12px", color: "#98a2b3", fontSize: "0.86rem" }}>
                            No description.
                          </p>
                        )}

                        <div style={{ display: "grid", gap: "8px", fontSize: "0.8rem", color: "#475467" }}>
                          <span>
                            <strong style={{ color: "#101828" }}>Milestone:</strong> {task.milestone_name || "General"}
                          </span>
                          <span>
                            <strong style={{ color: "#101828" }}>Due:</strong> {formatDate(task.due_date)}
                          </span>
                        </div>

                        <div style={{ marginTop: "12px" }}>
                          <label
                            htmlFor={`task-status-${task.id}`}
                            style={{
                              display: "block",
                              fontSize: "0.75rem",
                              color: "#475467",
                              fontWeight: 600,
                              marginBottom: "6px",
                            }}
                          >
                            Update status
                          </label>
                          <select
                            id={`task-status-${task.id}`}
                            value={task.status}
                            onChange={(event) => handleStatusChange(task, event.target.value)}
                            disabled={!isOwner || savingId === task.id}
                            style={{
                              width: "100%",
                              border: "1px solid #d0d5dd",
                              borderRadius: "8px",
                              padding: "8px 10px",
                              background: "#fff",
                              color: "#101828",
                              cursor: !isOwner || savingId === task.id ? "not-allowed" : "pointer",
                            }}
                          >
                            {STATUS_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
