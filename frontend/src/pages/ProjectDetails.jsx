import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Timer } from "lucide-react";
import api from "../services/api";
import "./ProjectDetails.css";

function ProjectDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);

  const [milestones, setMilestones] = useState([]);
  const [milestonesLoading, setMilestonesLoading] = useState(true);

  const [tasks, setTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(true);

  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskSubmitting, setTaskSubmitting] = useState(false);

  const [teamMembers, setTeamMembers] = useState([]);
  const [teamMembersLoading, setTeamMembersLoading] = useState(true);

  // =========================
  // Time Tracking state
  // =========================

  const [timeEntries, setTimeEntries] = useState([]);
  const [timeEntriesLoading, setTimeEntriesLoading] = useState(true);
  const [showTimeForm, setShowTimeForm] = useState(false);
  const [timeSubmitting, setTimeSubmitting] = useState(false);

  const [timeForm, setTimeForm] = useState({
    task: "",
    date: new Date().toISOString().split("T")[0],
    hours: "",
    description: "",
  });

  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    milestone: "",
    assigned_to: "",
    status: "TODO",
    priority: "MEDIUM",
    start_date: "",
    due_date: "",
    estimated_hours: "",
  });

  // =========================
  // Task form handlers
  // =========================

  const handleTaskChange = (event) => {
    const { name, value } = event.target;

    setTaskForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleCreateTask = async (event) => {
    event.preventDefault();

    if (!taskForm.title.trim()) {
      alert("Task title is required.");
      return;
    }

    try {
      setTaskSubmitting(true);

      const payload = {
        project: Number(id),
        title: taskForm.title.trim(),
        description: taskForm.description.trim(),
        status: taskForm.status,
        priority: taskForm.priority,
        start_date: taskForm.start_date || null,
        due_date: taskForm.due_date || null,
        estimated_hours: taskForm.estimated_hours || "0",
      };

      if (taskForm.milestone) {
        payload.milestone = Number(taskForm.milestone);
      }

      if (taskForm.assigned_to) {
        payload.assigned_to = Number(taskForm.assigned_to);
      }

      const response = await api.post(
        "projects/tasks/",
        payload
      );

      setTasks((prev) => [response.data, ...prev]);

      setTaskForm({
        title: "",
        description: "",
        milestone: "",
        assigned_to: "",
        status: "TODO",
        priority: "MEDIUM",
        start_date: "",
        due_date: "",
        estimated_hours: "",
      });

      setShowTaskForm(false);
    } catch (error) {
      console.error("Create task error:", error);
      console.error("Response:", error.response?.data);

      alert(
        error.response?.data?.detail ||
          "Failed to create task."
      );
    } finally {
      setTaskSubmitting(false);
    }
  };

  // =========================
  // Time form handlers
  // =========================

  const handleTimeChange = (event) => {
    const { name, value } = event.target;

    setTimeForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleCreateTimeEntry = async (event) => {
    event.preventDefault();

    if (!timeForm.task) {
      alert("Please select a task.");
      return;
    }

    if (!timeForm.date) {
      alert("Please select a date.");
      return;
    }

    if (!timeForm.hours || Number(timeForm.hours) <= 0) {
      alert("Please enter valid hours.");
      return;
    }

    try {
      setTimeSubmitting(true);

      const payload = {
        task: Number(timeForm.task),
        date: timeForm.date,
        hours: timeForm.hours,
        description: timeForm.description.trim(),
      };

      const response = await api.post(
        "projects/time-entries/",
        payload
      );

      setTimeEntries((prev) => [
        response.data,
        ...prev,
      ]);

      setTimeForm({
        task: "",
        date: new Date().toISOString().split("T")[0],
        hours: "",
        description: "",
      });

      setShowTimeForm(false);
    } catch (error) {
      console.error(
        "Create time entry error:",
        error
      );

      console.error(
        "Response:",
        error.response?.data
      );

      alert(
        error.response?.data?.detail ||
          "Failed to log time."
      );
    } finally {
      setTimeSubmitting(false);
    }
  };

  // =========================
  // Load project
  // =========================

  useEffect(() => {
    const loadProject = async () => {
      try {
        const response = await api.get(
          `projects/${id}/`
        );

        setProject(response.data);
      } catch (error) {
        console.error(
          "Load project error:",
          error
        );

        setProject(null);
      } finally {
        setLoading(false);
      }
    };

    const loadMilestones = async () => {
      try {
        setMilestonesLoading(true);

        const response = await api.get(
          `projects/milestones/?project=${id}`
        );

        console.log(
          "Milestones response:",
          response.data
        );

        setMilestones(response.data);
      } catch (error) {
        console.error(
          "Load milestones error:",
          error
        );

        setMilestones([]);
      } finally {
        setMilestonesLoading(false);
      }
    };

    const loadTasks = async () => {
      try {
        setTasksLoading(true);

        const response = await api.get(
          `projects/tasks/?project=${id}`
        );

        console.log(
          "Tasks response:",
          response.data
        );

        setTasks(response.data);
      } catch (error) {
        console.error(
          "Load tasks error:",
          error
        );

        setTasks([]);
      } finally {
        setTasksLoading(false);
      }
    };

    const loadTeamMembers = async () => {
      try {
        setTeamMembersLoading(true);

        const response = await api.get(
          "projects/team-members/"
        );

        console.log(
          "Team members response:",
          response.data
        );

        setTeamMembers(response.data);
      } catch (error) {
        console.error(
          "Load team members error:",
          error
        );

        setTeamMembers([]);
      } finally {
        setTeamMembersLoading(false);
      }
    };

    const loadTimeEntries = async () => {
      try {
        setTimeEntriesLoading(true);

        const response = await api.get(
          `projects/time-entries/?project=${id}`
        );

        console.log(
          "Time entries response:",
          response.data
        );

        setTimeEntries(response.data);
      } catch (error) {
        console.error(
          "Load time entries error:",
          error
        );

        setTimeEntries([]);
      } finally {
        setTimeEntriesLoading(false);
      }
    };

    loadProject();
    loadMilestones();
    loadTasks();
    loadTeamMembers();
    loadTimeEntries();
  }, [id]);

  // =========================
  // Calculate total hours
  // =========================

  const totalProjectHours = timeEntries.reduce(
    (total, entry) => {
      return total + Number(entry.hours || 0);
    },
    0
  );

  // =========================
  // Loading state
  // =========================

  if (loading) {
    return (
      <div className="project-details-page">
        <div className="project-loading">
          Loading project...
        </div>
      </div>
    );
  }

  // =========================
  // Project not found
  // =========================

  if (!project) {
    return (
      <div className="project-details-page">
        <div className="project-empty">
          <h2>Project not found</h2>

          <button
            onClick={() => navigate("/clients")}
          >
            Back to Clients
          </button>
        </div>
      </div>
    );
  }

  // =========================
  // Main UI
  // =========================

  return (
    <div className="project-details-page">

      {/* Back button */}

      <button
        className="back-btn"
        onClick={() => navigate("/clients")}
      >
        ← Back to Clients
      </button>

      {/* =========================
          Project Hero
      ========================= */}

      <div className="project-hero">

        <div>

          <span className="project-code">
            {project.code}
          </span>

          <h1>
            {project.name}
          </h1>

          <p>
            {project.description ||
              "No project description available."}
          </p>

        </div>

        <div className="project-hero-status">

          <span
            className={`project-status ${project.status
              .toLowerCase()
              .replace("_", "-")}`}
          >
            {project.status.replace(
              "_",
              " "
            )}
          </span>

          <div className="project-progress">

            <div className="progress-label">

              <span>
                Progress
              </span>

              <strong>
                {project.progress}%
              </strong>

            </div>

            <div className="progress-track">

              <div
                className="progress-fill"
                style={{
                  width: `${project.progress}%`,
                }}
              />

            </div>

          </div>

        </div>

      </div>

      {/* =========================
          Project Information
      ========================= */}

      <div className="project-info-grid">

        <div className="project-info-card">

          <span>
            Client
          </span>

          <strong>
            {project.client_details?.company ||
              project.client_details?.name ||
              "No client"}
          </strong>

        </div>

        <div className="project-info-card">

          <span>
            Project Manager
          </span>

          <strong>
            {project.project_manager_name ||
              "Not assigned"}
          </strong>

        </div>

        <div className="project-info-card">

          <span>
            Start Date
          </span>

          <strong>
            {project.start_date || "-"}
          </strong>

        </div>

        <div className="project-info-card">

          <span>
            Deadline
          </span>

          <strong>
            {project.deadline || "-"}
          </strong>

        </div>

        <div className="project-info-card">

          <span>
            Budget
          </span>

          <strong>
            ₹{project.budget}
          </strong>

        </div>

        <div className="project-info-card">

          <span>
            Team Members
          </span>

          <strong>
            {project.member_ids?.length || 0}
          </strong>

        </div>

      </div>

      {/* =========================
          Project Overview
      ========================= */}

      <div className="project-section">

        <div className="section-header">

          <h2>
            Project Overview
          </h2>

        </div>

        <div className="overview-content">

          <p>
            {project.description ||
              "No additional project description available."}
          </p>

        </div>

      </div>

      {/* =========================
          Milestones
      ========================= */}

      <div className="project-section">

        <div className="section-header">

          <h2>
            Milestones
          </h2>

        </div>

        {milestonesLoading ? (

          <p>
            Loading milestones...
          </p>

        ) : milestones.length === 0 ? (

          <p className="empty-module">
            No milestones found for this project.
          </p>

        ) : (

          <div className="milestones-list">

            {milestones.map(
              (milestone) => (

                <div
                  className="milestone-item"
                  key={milestone.id}
                >

                  <div>

                    <strong>
                      {milestone.name}
                    </strong>

                    {milestone.description && (
                      <p>
                        {milestone.description}
                      </p>
                    )}

                    <small>
                      {milestone.start_date ||
                        "-"}{" "}
                      →{" "}
                      {milestone.due_date ||
                        "-"}
                    </small>

                  </div>

                  <div className="milestone-meta">

                    <span>
                      {milestone.status ||
                        "PLANNING"}
                    </span>

                  </div>

                </div>

              )
            )}

          </div>

        )}

      </div>

      {/* =========================
          Tasks
      ========================= */}

      <div className="project-section">

        <div className="section-header task-section-header">

          <h2>
            Tasks
          </h2>

          <button
            className="add-task-btn"
            onClick={() =>
              setShowTaskForm(
                (prev) => !prev
              )
            }
          >
            {showTaskForm
              ? "Cancel"
              : "+ Add Task"}
          </button>

        </div>

        {/* =========================
            Create Task Form
        ========================= */}

        {showTaskForm && (

          <form
            className="task-form"
            onSubmit={handleCreateTask}
          >

            <div className="form-grid">

              <div className="form-field">

                <label>
                  Task Title *
                </label>

                <input
                  type="text"
                  name="title"
                  value={taskForm.title}
                  onChange={handleTaskChange}
                  placeholder="Enter task title"
                  required
                />

              </div>

              <div className="form-field">

                <label>
                  Estimated Hours
                </label>

                <input
                  type="number"
                  name="estimated_hours"
                  value={
                    taskForm.estimated_hours
                  }
                  onChange={
                    handleTaskChange
                  }
                  min="0"
                  step="0.5"
                  placeholder="e.g. 8"
                />

              </div>

            </div>

            <div className="form-field">

              <label>
                Description
              </label>

              <textarea
                name="description"
                value={
                  taskForm.description
                }
                onChange={
                  handleTaskChange
                }
                rows="3"
                placeholder="Describe the task"
              />

            </div>

            <div className="form-grid">

              <div className="form-field">

                <label>
                  Milestone
                </label>

                <select
                  name="milestone"
                  value={taskForm.milestone}
                  onChange={handleTaskChange}
                >

                  <option value="">
                    No milestone
                  </option>

                  {milestones.map(
                    (milestone) => (
                      <option
                        key={milestone.id}
                        value={milestone.id}
                      >
                        {milestone.name}
                      </option>
                    )
                  )}

                </select>

              </div>

              <div className="form-field">

                <label>
                  Assignee
                </label>

                <select
                  name="assigned_to"
                  value={taskForm.assigned_to}
                  onChange={handleTaskChange}
                  disabled={teamMembersLoading}
                >

                  <option value="">
                    Unassigned
                  </option>

                  {teamMembers.map(
                    (member) => (
                      <option
                        key={member.id}
                        value={member.user_id}
                      >
                        {member.name}
                      </option>
                    )
                  )}

                </select>

              </div>

            </div>

            <div className="form-grid">

              <div className="form-field">

                <label>
                  Status
                </label>

                <select
                  name="status"
                  value={
                    taskForm.status
                  }
                  onChange={
                    handleTaskChange
                  }
                >

                  <option value="TODO">
                    To Do
                  </option>

                  <option value="IN_PROGRESS">
                    In Progress
                  </option>

                  <option value="REVIEW">
                    Review
                  </option>

                  <option value="DONE">
                    Done
                  </option>

                  <option value="CANCELLED">
                    Cancelled
                  </option>

                </select>

              </div>

              <div className="form-field">

                <label>
                  Priority
                </label>

                <select
                  name="priority"
                  value={
                    taskForm.priority
                  }
                  onChange={
                    handleTaskChange
                  }
                >

                  <option value="LOW">
                    Low
                  </option>

                  <option value="MEDIUM">
                    Medium
                  </option>

                  <option value="HIGH">
                    High
                  </option>

                  <option value="URGENT">
                    Urgent
                  </option>

                </select>

              </div>

            </div>

            <div className="form-grid">

              <div className="form-field">

                <label>
                  Start Date
                </label>

                <input
                  type="date"
                  name="start_date"
                  value={
                    taskForm.start_date
                  }
                  onChange={
                    handleTaskChange
                  }
                />

              </div>

              <div className="form-field">

                <label>
                  Due Date
                </label>

                <input
                  type="date"
                  name="due_date"
                  value={
                    taskForm.due_date
                  }
                  onChange={
                    handleTaskChange
                  }
                />

              </div>

            </div>

            <div className="task-form-actions">

              <button
                type="submit"
                className="save-task-btn"
                disabled={
                  taskSubmitting
                }
              >
                {taskSubmitting
                  ? "Creating..."
                  : "Create Task"}
              </button>

            </div>

          </form>

        )}

        {/* =========================
            Task List
        ========================= */}

        {tasksLoading ? (

          <p>
            Loading tasks...
          </p>

        ) : tasks.length === 0 ? (

          <p className="empty-module">
            No tasks found for this project.
          </p>

        ) : (

          <div className="tasks-list">

            {tasks.map(
              (task) => (

                <div
                  className="task-item"
                  key={task.id}
                >

                  <div className="task-main">

                    <strong>
                      {task.title}
                    </strong>

                    {task.description && (
                      <p>
                        {task.description}
                      </p>
                    )}

                    <small>
                      {task.start_date ||
                        "-"}{" "}
                      →{" "}
                      {task.due_date ||
                        "-"}
                    </small>

                  </div>

                  <div className="task-meta">

                    <span className="task-status">
                      {task.status}
                    </span>

                    <span className="task-priority">
                      {task.priority}
                    </span>

                    <span>
                      {task.assigned_to_name ||
                        "Unassigned"}
                    </span>

                  </div>

                </div>

              )
            )}

          </div>

        )}

      </div>

      {/* =========================
          Time Tracking
      ========================= */}

      <div className="project-section">

        <div className="section-header task-section-header">

          <div>

            <h2>
              <Timer size={17} aria-hidden="true" /> Time Tracking
            </h2>

            <p className="time-total">
              Total project hours:{" "}
              <strong>
                {totalProjectHours.toFixed(2)} h
              </strong>
            </p>

          </div>

          <button
            className="add-task-btn"
            onClick={() =>
              setShowTimeForm(
                (prev) => !prev
              )
            }
          >
            {showTimeForm
              ? "Cancel"
              : "+ Log Time"}
          </button>

        </div>

        {/* =========================
            Log Time Form
        ========================= */}

        {showTimeForm && (

          <form
            className="task-form"
            onSubmit={handleCreateTimeEntry}
          >

            <div className="form-grid">

              <div className="form-field">

                <label>
                  Task *
                </label>

                <select
                  name="task"
                  value={timeForm.task}
                  onChange={handleTimeChange}
                  required
                >

                  <option value="">
                    Select a task
                  </option>

                  {tasks.map(
                    (task) => (
                      <option
                        key={task.id}
                        value={task.id}
                      >
                        {task.title}
                      </option>
                    )
                  )}

                </select>

              </div>

              <div className="form-field">

                <label>
                  Date *
                </label>

                <input
                  type="date"
                  name="date"
                  value={timeForm.date}
                  onChange={handleTimeChange}
                  required
                />

              </div>

            </div>

            <div className="form-grid">

              <div className="form-field">

                <label>
                  Hours *
                </label>

                <input
                  type="number"
                  name="hours"
                  value={timeForm.hours}
                  onChange={handleTimeChange}
                  min="0.01"
                  step="0.01"
                  placeholder="e.g. 3.5"
                  required
                />

              </div>

              <div className="form-field">

                <label>
                  Description
                </label>

                <input
                  type="text"
                  name="description"
                  value={
                    timeForm.description
                  }
                  onChange={
                    handleTimeChange
                  }
                  placeholder="What did you work on?"
                />

              </div>

            </div>

            <div className="task-form-actions">

              <button
                type="submit"
                className="save-task-btn"
                disabled={timeSubmitting}
              >
                {timeSubmitting
                  ? "Saving..."
                  : "Save Time Entry"}
              </button>

            </div>

          </form>

        )}

        {/* =========================
            Time Entry List
        ========================= */}

        {timeEntriesLoading ? (

          <p>
            Loading time entries...
          </p>

        ) : timeEntries.length === 0 ? (

          <p className="empty-module">
            No time entries found for this project.
          </p>

        ) : (

          <div className="time-entries-list">

            {timeEntries.map(
              (entry) => (

                <div
                  className="time-entry-item"
                  key={entry.id}
                >

                  <div className="time-entry-main">

                    <strong>
                      {entry.task_title}
                    </strong>

                    {entry.description && (
                      <p>
                        {entry.description}
                      </p>
                    )}

                    <small>
                      {entry.date}
                    </small>

                  </div>

                  <div className="time-entry-meta">

                    <span>
                      {entry.user_name}
                    </span>

                    <strong>
                      {Number(
                        entry.hours
                      ).toFixed(2)}{" "}
                      h
                    </strong>

                  </div>

                </div>

              )
            )}

          </div>

        )}

      </div>

    </div>
  );
}

export default ProjectDetails;