import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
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

    useEffect(() => {
      const loadProject = async () => {
        try {
          const response = await api.get(`projects/${id}/`);
          setProject(response.data);
        } catch (error) {
          console.error("Load project error:", error);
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

          console.log("Milestones response:", response.data);

          setMilestones(response.data);
        } catch (error) {
          console.error("Load milestones error:", error);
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
      
          console.log("Tasks response:", response.data);
      
          setTasks(response.data);
        } catch (error) {
          console.error("Load tasks error:", error);
          setTasks([]);
        } finally {
          setTasksLoading(false);
        }
      };

      loadProject();
      loadMilestones();
      loadTasks();
    }, [id]);


  if (loading) {
    return (
      <div className="project-details-page">
        <div className="project-loading">
          Loading project...
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="project-details-page">
        <div className="project-empty">
          <h2>Project not found</h2>
          <button onClick={() => navigate("/clients")}>
            Back to Clients
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="project-details-page">

      <button
        className="back-btn"
        onClick={() => navigate("/clients")}
      >
        ← Back to Clients
      </button>

      <div className="project-hero">
        <div>
          <span className="project-code">
            {project.code}
          </span>

          <h1>{project.name}</h1>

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
            {project.status.replace("_", " ")}
          </span>

          <div className="project-progress">
            <div className="progress-label">
              <span>Progress</span>
              <strong>{project.progress}%</strong>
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

      <div className="project-info-grid">

        <div className="project-info-card">
          <span>Client</span>
          <strong>
            {project.client_details?.company ||
              project.client_details?.name ||
              "No client"}
          </strong>
        </div>

        <div className="project-info-card">
          <span>Project Manager</span>
          <strong>
            {project.project_manager_name || "Not assigned"}
          </strong>
        </div>

        <div className="project-info-card">
          <span>Start Date</span>
          <strong>
            {project.start_date || "-"}
          </strong>
        </div>

        <div className="project-info-card">
          <span>Deadline</span>
          <strong>
            {project.deadline || "-"}
          </strong>
        </div>

        <div className="project-info-card">
          <span>Budget</span>
          <strong>
            ₹{project.budget}
          </strong>
        </div>

        <div className="project-info-card">
          <span>Team Members</span>
          <strong>
            {project.member_ids?.length || 0}
          </strong>
        </div>

      </div>

      <div className="project-section">
        <div className="section-header">
          <h2>Project Overview</h2>
        </div>

        <div className="overview-content">
          <p>
            {project.description ||
              "No additional project description available."}
          </p>
        </div>
      </div>

        <div className="project-section">
          <div className="section-header">
            <h2>Milestones</h2>
          </div>

          {milestonesLoading ? (
            <p>Loading milestones...</p>
          ) : milestones.length === 0 ? (
            <p className="empty-module">
              No milestones found for this project.
            </p>
          ) : (
            <div className="milestones-list">
              {milestones.map((milestone) => (
                <div
                  className="milestone-item"
                  key={milestone.id}
                >
                  <div>
                    <strong>{milestone.name}</strong>
            
                    {milestone.description && (
                      <p>{milestone.description}</p>
                    )}

                    <small>
                      {milestone.start_date || "-"} →{" "}
                      {milestone.due_date || "-"}
                    </small>
                  </div>
                
                  <div className="milestone-meta">
                    <span>
                      {milestone.status || "PLANNING"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>




        <div className="project-section">
          <div className="section-header">
            <h2>Tasks</h2>
          </div>
            
          {tasksLoading ? (
            <p>Loading tasks...</p>
          ) : tasks.length === 0 ? (
            <p className="empty-module">
              No tasks found for this project.
            </p>
          ) : (
            <div className="tasks-list">
              {tasks.map((task) => (
                <div className="task-item" key={task.id}>
                  <div className="task-main">
                    <strong>{task.title}</strong>
            
                    {task.description && (
                      <p>{task.description}</p>
                    )}
        
                    <small>
                      {task.start_date || "-"} →{" "}
                      {task.due_date || "-"}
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
                      {task.assigned_to_name || "Unassigned"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      
    </div>
  );
}

export default ProjectDetails;