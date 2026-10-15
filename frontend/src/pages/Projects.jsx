import { useEffect, useState } from "react";
import { FileText, ListChecks, MessageSquare, Paperclip, Tag, Timer, Trash2 } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

function Projects() {
  const { user } = useAuth();
  const canCreateProjects = ["SUPER_ADMIN", "HR_ADMIN", "MANAGER"].includes(
    user?.role
  );
  const canManageProject = (project) =>
    canCreateProjects ||
    Number(project.project_manager) === Number(user?.auth_user_id);

  const getProjectEmployees = (projectId) => {
    const project = projects.find(
      (item) => Number(item.id) === Number(projectId)
    );
    const memberIds = new Set(
      (project?.member_ids || project?.members || []).map(Number)
    );

    return employees.filter((employee) =>
      memberIds.has(Number(employee.user_id))
    );
  };

  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [tasks, setTasks] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [milestoneSaving, setMilestoneSaving] = useState(false);
  const [milestoneDeletingId, setMilestoneDeletingId] = useState(null);
  const [taskSaving, setTaskSaving] = useState(false);
  const [cloningTaskId, setCloningTaskId] = useState(null);
  const [cloneTaskError, setCloneTaskError] = useState("");
  const [taskStatusSavingId, setTaskStatusSavingId] = useState(null);
  const [taskStatusError, setTaskStatusError] = useState("");

  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [milestoneError, setMilestoneError] = useState("");
  const [taskError, setTaskError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [showMilestoneForm, setShowMilestoneForm] =
    useState(null);
  const [editingMilestoneId, setEditingMilestoneId] = useState(null);
  const [showTaskForm, setShowTaskForm] = useState(null);

  const [clients, setClients] = useState([]);


  const [recurringTasks, setRecurringTasks] = useState([]);
  const [recurringTaskSaving, setRecurringTaskSaving] = useState(false);
  const [recurringTaskError, setRecurringTaskError] = useState("");
  const [showRecurringTaskForm, setShowRecurringTaskForm] = useState(false);

  const [taskLabels, setTaskLabels] = useState([]);
  const [labelAssignments, setLabelAssignments] = useState([]);
  const [labelSaving, setLabelSaving] = useState(false);
  const [labelError, setLabelError] = useState("");
  const [newLabelName, setNewLabelName] = useState("");
  const [selectedLabelId, setSelectedLabelId] = useState("");
  const [showLabelForm, setShowLabelForm] = useState(null);

  const [recurringTaskForm, setRecurringTaskForm] = useState({
    project: "",
    title: "",
    description: "",
    assigned_to: "",
    frequency: "WEEKLY",
    next_run: "",
    end_date: "",
    is_active: true,
  });

  const [form, setForm] = useState({
    name: "",
    code: "",
    description: "",
    client: "",
    start_date: "",
    deadline: "",
    status: "PLANNING",
    project_manager: "",
    members: [],
    selectedMember: "",
    budget: "",
  });

  const [milestoneForm, setMilestoneForm] = useState({
    project: "",
    name: "",
    description: "",
    start_date: "",
    due_date: "",
    status: "PENDING",
  });

  const [taskForm, setTaskForm] = useState({
    project: "",
    milestone: "",
    title: "",
    description: "",
    assigned_to: "",
    status: "TODO",
    priority: "MEDIUM",
    start_date: "",
    due_date: "",
    estimated_hours: "",
  });


  // ==========================================
  // TIME TRACKING STATE
  // ==========================================
  const [timeEntries, setTimeEntries] = useState([]);
  const [timeEntrySaving, setTimeEntrySaving] = useState(false);
  const [timeEntryError, setTimeEntryError] = useState("");
  const [timeEntryDeletingId, setTimeEntryDeletingId] = useState(null);
  const [editingTimeEntryId, setEditingTimeEntryId] = useState(null);
  const [showTimeEntryForm, setShowTimeEntryForm] = useState(null);

  const [timeEntryForm, setTimeEntryForm] = useState({
    task: "",
    date: new Date().toISOString().split("T")[0],
    hours: "",
    description: "",
  });

  // ==========================================
  // COMMENTS STATE
  // ==========================================
  const [comments, setComments] = useState([]);
  const [commentSaving, setCommentSaving] = useState(false);
  const [mentionableUsers, setMentionableUsers] = useState([]);
  const [mentionSearch, setMentionSearch] = useState("");
  const [showMentionSuggestions, setShowMentionSuggestions] = useState(false);
  const [selectedMentions, setSelectedMentions] = useState([]);
  const [commentError, setCommentError] = useState("");
  const [showCommentForm, setShowCommentForm] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [attachmentSaving, setAttachmentSaving] = useState(false);
  const [attachmentError, setAttachmentError] = useState("");
  const [showAttachmentForm, setShowAttachmentForm] = useState(null);
  const [checklistItems, setChecklistItems] = useState([]);
  const [checklistSaving, setChecklistSaving] = useState(false);
  const [checklistError, setChecklistError] = useState("");
  const [checklistTitle, setChecklistTitle] = useState("");

  const [commentForm, setCommentForm] = useState({
    task: "",
    comment: "",
  });



  const handleRecurringTaskChange = (event) => {
    const { name, value, type, checked } = event.target;

    setRecurringTaskForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const openRecurringTaskForm = (projectId) => {
    setRecurringTaskError("");

    setRecurringTaskForm({
      project: projectId,
      title: "",
      description: "",
      assigned_to: "",
      frequency: "WEEKLY",
      next_run: "",
      end_date: "",
      is_active: true,
    });

    setShowRecurringTaskForm(true);
  };

  const closeRecurringTaskForm = () => {
    setShowRecurringTaskForm(false);
    setRecurringTaskError("");
  };

  const getProjectRecurringTasks = (projectId) =>
  recurringTasks.filter(
    (task) => Number(task.project) === Number(projectId)
  );




  const handleCreateRecurringTask = async (event) => {
    event.preventDefault();

    if (!recurringTaskForm.title.trim()) {
      setRecurringTaskError("Recurring task title is required.");
      return;
    }

    if (!recurringTaskForm.next_run) {
      setRecurringTaskError("Next run date is required.");
      return;
    }

    try {
      setRecurringTaskSaving(true);
      setRecurringTaskError("");

      await api.post("projects/recurring-tasks/", {
        project: Number(recurringTaskForm.project),
        title: recurringTaskForm.title.trim(),
        description: recurringTaskForm.description,
        assigned_to: recurringTaskForm.assigned_to
          ? Number(recurringTaskForm.assigned_to)
          : null,
        frequency: recurringTaskForm.frequency,
        next_run: recurringTaskForm.next_run,
        end_date: recurringTaskForm.end_date || null,
        is_active: recurringTaskForm.is_active,
      });

      await loadRecurringTasks();
      closeRecurringTaskForm();
    } catch (err) {
      setRecurringTaskError(
        err.response?.data?.detail ||
          "Failed to create recurring task."
      );
    } finally {
      setRecurringTaskSaving(false);
    }
  };



  const loadTaskLabels = async () => {
    try {
      const response = await api.get(
        "projects/labels/"
      );

      setTaskLabels(response.data);
    } catch (err) {
      console.error(
        "Load task labels error:",
        err
      );
    }
  };

  const loadLabelAssignments = async () => {
    try {
      const response = await api.get(
        "projects/label-assignments/"
      );

      setLabelAssignments(response.data);
    } catch (err) {
      console.error(
        "Load label assignments error:",
        err
      );
    }
  };


  // ==========================================
  // LOAD PROJECTS
  // ==========================================
  const loadProjects = async () => {
    try {
      const response = await api.get("projects/");
      setProjects(response.data);
    } catch (err) {
      console.error("Projects error:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load projects."
      );
    }
  };

  // ==========================================
  // LOAD TEAM MEMBERS
  // ==========================================
  const loadEmployees = async () => {
    try {
      const response = await api.get(
        "projects/team-members/"
      );

      setEmployees(response.data);
    } catch (err) {
      console.error("Team members error:", err);

      setFormError(
        err.response?.data?.detail ||
          "Unable to load employees."
      );
    }
  };

  // ==========================================
  // LOAD client
  // ==========================================

  const loadClients = async () => {
    try {
      const response = await api.get("projects/clients/");
      setClients(response.data);
    } catch (err) {
      console.error("Load clients error:", err);
      setClients([]);
    }
  };

  // ==========================================
  // LOAD MILESTONES
  // ==========================================
  const loadMilestones = async () => {
    try {
      const response = await api.get(
        "projects/milestones/"
      );

      setMilestones(response.data);
    } catch (err) {
      console.error("Milestones error:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load milestones."
      );
    }
  };

  // ==========================================
  // LOAD TASKS
  // ==========================================
  const loadTasks = async () => {
    try {
      const response = await api.get(
        "projects/tasks/"
      );

      setTasks(response.data);
    } catch (err) {
      console.error("Tasks error:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load tasks."
      );
    }
  };


  const loadRecurringTasks = async () => {
    try {
      const response = await api.get("projects/recurring-tasks/");
      setRecurringTasks(response.data);
    } catch (err) {
      setRecurringTaskError(
        err.response?.data?.detail || "Failed to load recurring tasks."
      );
    }
  };


  // ==========================================
  // LOAD TIME ENTRIES
  // ==========================================
  const loadTimeEntries = async () => {
    try {
      const response = await api.get("projects/time-entries/");
      setTimeEntries(response.data);
    } catch (err) {
      console.error("Time entries error:", err);

      setTimeEntryError(
        err.response?.data?.detail ||
          "Unable to load time entries."
      );
    }
  };

  // ==========================================
  // LOAD COMMENTS
  // ==========================================
  const loadComments = async () => {
    try {
      const response = await api.get("projects/comments/");
      setComments(response.data);
    } catch (err) {
      console.error("Comments error:", err);

      setCommentError(
        err.response?.data?.detail ||
          "Unable to load comments."
      );
    }
  };

  const loadAttachments = async () => {
    try {
        const response = await api.get("projects/attachments/");
        setAttachments(response.data);
      } catch (err) {
        console.error("Load attachments error:", err);
      }
    };

  const loadChecklistItems = async () => {
    try {
      const response = await api.get(
        "projects/checklist/"
      );
      setChecklistItems(response.data);
    } catch (err) {
      console.error(
        "Load checklist items error:",
        err
      );
    }
  };

  const loadMentionableUsers = async (search = "") => {
    try {
      const response = await api.get(
        `projects/mentionable-users/?search=${encodeURIComponent(search)}`
      );

      setMentionableUsers(response.data);
    } catch (err) {
      console.error("Load mentionable users error:", err);
      setMentionableUsers([]);
    }
  };


  const getTaskChecklistItems = (taskId) => {
    return checklistItems.filter(
      (item) => Number(item.task) === Number(taskId)
    );
  };

  const getChecklistProgress = (taskId) => {
    const items = getTaskChecklistItems(taskId);

    if (items.length === 0) {
      return 0;
    }

    const completed = items.filter(
      (item) => item.is_completed
    ).length;

    return Math.round(
      (completed / items.length) * 100
    );
  };


  const handleChecklistToggle = async (item) => {
    try {
      setChecklistError("");

      const response = await api.patch(
        `projects/checklist/${item.id}/`,
        {
          is_completed: !item.is_completed,
        }
      );

      setChecklistItems((currentItems) =>
        currentItems.map((currentItem) =>
          currentItem.id === item.id
            ? response.data
            : currentItem
        )
      );
    } catch (err) {
      console.error(
        "Checklist toggle error:",
        err
      );

      setChecklistError(
        "Unable to update checklist item."
      );
    }
  };


  const handleDeleteChecklistItem = async (itemId) => {
    try {
      setChecklistError("");

      await api.delete(
        `projects/checklist/${itemId}/`
      );

      setChecklistItems((currentItems) =>
        currentItems.filter(
          (item) => item.id !== itemId
        )
      );
    } catch (err) {
      console.error(
        "Delete checklist item error:",
        err
      );

      setChecklistError(
        "Unable to delete checklist item."
      );
    }
  };


  const handleCreateLabel = async () => {
    const name = newLabelName.trim();

    if (!name) {
      setLabelError("Please enter a label name.");
      return;
    }

    try {
      setLabelSaving(true);
      setLabelError("");

      const response = await api.post(
        "projects/labels/",
        {
          name,
        }
      );

      setTaskLabels((currentLabels) => [
        ...currentLabels,
        response.data,
      ]);

      setNewLabelName("");
      setSelectedLabelId(response.data.id);
    } catch (err) {
      console.error("Create label error:", err);

      if (err.response?.data?.name) {
        setLabelError(
          Array.isArray(err.response.data.name)
            ? err.response.data.name[0]
            : "Unable to create label."
        );
      } else {
        setLabelError("Unable to create label.");
      }
    } finally {
      setLabelSaving(false);
    }
  };


  const handleAssignLabel = async (taskId) => {
    if (!selectedLabelId) {
      setLabelError("Please select a label.");
      return;
    }

    const alreadyAssigned = labelAssignments.some(
      (assignment) =>
        Number(assignment.task) === Number(taskId) &&
        Number(assignment.label) === Number(selectedLabelId)
    );

    if (alreadyAssigned) {
      setLabelError("This label is already assigned to the task.");
      return;
    }

    try {
      setLabelSaving(true);
      setLabelError("");

      const response = await api.post(
        "projects/label-assignments/",
        {
          task: taskId,
          label: Number(selectedLabelId),
        }
      );

      setLabelAssignments((currentAssignments) => [
        ...currentAssignments,
        response.data,
      ]);

      setSelectedLabelId("");
      setShowLabelForm(null);
    } catch (err) {
      console.error("Assign label error:", err);
      setLabelError("Unable to assign label.");
    } finally {
      setLabelSaving(false);
    }
  };


  const handleRemoveLabel = async (assignmentId) => {
    try {
      setLabelSaving(true);
      setLabelError("");

      await api.delete(
        `projects/label-assignments/${assignmentId}/`
      );

      setLabelAssignments((currentAssignments) =>
        currentAssignments.filter(
          (assignment) => assignment.id !== assignmentId
        )
      );
    } catch (err) {
      console.error("Remove label error:", err);
      setLabelError("Unable to remove label.");
    } finally {
      setLabelSaving(false);
    }
  };


  const handleAddChecklistItem = async (taskId) => {
    const title = checklistTitle.trim();

    if (!title) {
      setChecklistError("Please enter a checklist item.");
      return;
    }

    try {
      setChecklistSaving(true);
      setChecklistError("");

      await api.post(
        "projects/checklist/",
        {
          task: taskId,
          title,
        }
      );

      setChecklistTitle("");
      await loadChecklistItems();
    } catch (err) {
      console.error(
        "Add checklist item error:",
        err
      );

      setChecklistError(
        "Unable to add checklist item."
      );
    } finally {
      setChecklistSaving(false);
    }
  };


  // ==========================================
  // INITIAL LOAD
  // ==========================================
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);

      await Promise.all([
        loadProjects(),
        loadEmployees(),
        loadClients(),
        loadMilestones(),
        loadTasks(),
        loadRecurringTasks(),
        loadTimeEntries(),
        loadComments(),
        loadAttachments(),
        loadChecklistItems(),
        loadTaskLabels(),
        loadLabelAssignments(),
      ]);

      setLoading(false);
    };

    loadData();
  }, []);

  // ==========================================
  // HANDLE PROJECT FORM CHANGE
  // ==========================================
  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ==========================================
  // RESET PROJECT FORM
  // ==========================================
  const resetForm = () => {
    setForm({
      name: "",
      code: "",
      description: "",
      client: "",
      start_date: "",
      deadline: "",
      status: "PLANNING",
      project_manager: "",
      members: [],
      selectedMember: "",
      budget: "",
    });

    setFormError("");
  };

  // ==========================================
  // ADD TEAM MEMBER
  // ==========================================
  const handleAddMember = () => {
    if (!form.selectedMember) {
      return;
    }

    const userId = Number(form.selectedMember);

    if (form.members.includes(userId)) {
      return;
    }

    setForm((previous) => ({
      ...previous,
      members: [
        ...previous.members,
        userId,
      ],
      selectedMember: "",
    }));
  };

  // ==========================================
  // REMOVE TEAM MEMBER
  // ==========================================
  const handleRemoveMember = (userId) => {
    setForm((previous) => ({
      ...previous,
      members: previous.members.filter(
        (id) => id !== userId
      ),
    }));
  };

  // ==========================================
  // CREATE PROJECT
  // ==========================================
  const handleCreateProject = async (event) => {
    event.preventDefault();

    setFormError("");

    if (!form.name.trim()) {
      setFormError(
        "Project name is required."
      );
      return;
    }

    if (!form.code.trim()) {
      setFormError(
        "Project code is required."
      );
      return;
    }

    if (!form.project_manager) {
      setFormError(
        "Please select a project manager."
      );
      return;
    }

    try {
      setSaving(true);

      const payload = {
        name: form.name.trim(),
        code: form.code.trim(),
        description: form.description,
        client: form.client
          ? Number(form.client)
          : null,
        start_date:
          form.start_date || null,
        deadline:
          form.deadline || null,
        status: form.status,
        project_manager: Number(
          form.project_manager
        ),
        members: form.members,
        budget: form.budget || "0",
      };

      await api.post(
        "projects/",
        payload
      );

      resetForm();
      setShowForm(false);

      await loadProjects();
    } catch (err) {
      console.error(
        "Create project error:",
        err
      );

      const data = err.response?.data;

      if (
        typeof data === "object" &&
        data !== null
      ) {
        const messages = Object.entries(
          data
        )
          .map(([field, message]) => {
            const text = Array.isArray(
              message
            )
              ? message.join(", ")
              : message;

            return `${field}: ${text}`;
          })
          .join(" | ");

        setFormError(
          messages ||
            "Unable to create project."
        );
      } else {
        setFormError(
          "Unable to create project."
        );
      }
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // HANDLE MILESTONE FORM CHANGE
  // ==========================================
  const handleMilestoneChange = (event) => {
    const { name, value } = event.target;

    setMilestoneForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ==========================================
  // OPEN MILESTONE FORM
  // ==========================================
  const openMilestoneForm = (projectId) => {
    setMilestoneError("");
    setEditingMilestoneId(null);

    setMilestoneForm({
      project: String(projectId),
      name: "",
      description: "",
      start_date: "",
      due_date: "",
      status: "PENDING",
    });

    setShowMilestoneForm(projectId);
  };

  const openMilestoneEditForm = (milestone) => {
    setMilestoneError("");
    setMilestoneForm({
      project: String(milestone.project),
      name: milestone.name,
      description: milestone.description || "",
      start_date: milestone.start_date || "",
      due_date: milestone.due_date || "",
      status: milestone.status,
    });
    setEditingMilestoneId(milestone.id);
    setShowMilestoneForm(milestone.project);
  };

  // ==========================================
  // CLOSE MILESTONE FORM
  // ==========================================
  const closeMilestoneForm = () => {
    setShowMilestoneForm(null);
    setEditingMilestoneId(null);

    setMilestoneForm({
      project: "",
      name: "",
      description: "",
      start_date: "",
      due_date: "",
      status: "PENDING",
    });

    setMilestoneError("");
  };

  // ==========================================
  // CREATE MILESTONE
  // ==========================================
  const handleCreateMilestone = async (event) => {
    event.preventDefault();

    setMilestoneError("");

    if (!milestoneForm.name.trim()) {
      setMilestoneError(
        "Milestone name is required."
      );
      return;
    }

    if (!milestoneForm.due_date) {
      setMilestoneError(
        "Milestone due date is required."
      );
      return;
    }

    try {
      setMilestoneSaving(true);

      const payload = {
        project: Number(
          milestoneForm.project
        ),
        name: milestoneForm.name.trim(),
        description:
          milestoneForm.description,
        start_date:
          milestoneForm.start_date || null,
        due_date:
          milestoneForm.due_date || null,
        status: milestoneForm.status,
      };

      if (editingMilestoneId) {
        await api.patch(
          `projects/milestones/${editingMilestoneId}/`,
          payload
        );
      } else {
        await api.post("projects/milestones/", payload);
      }

      await loadMilestones();

      closeMilestoneForm();
    } catch (err) {
      console.error(
        "Create milestone error:",
        err
      );

      const data = err.response?.data;

      if (
        typeof data === "object" &&
        data !== null
      ) {
        const messages = Object.entries(
          data
        )
          .map(([field, message]) => {
            const text = Array.isArray(
              message
            )
              ? message.join(", ")
              : message;

            return `${field}: ${text}`;
          })
          .join(" | ");

        setMilestoneError(
          messages ||
            "Unable to create milestone."
        );
      } else {
        setMilestoneError(
          "Unable to create milestone."
        );
      }
    } finally {
      setMilestoneSaving(false);
    }
  };

  const handleDeleteMilestone = async (milestone) => {
    if (!window.confirm(`Delete milestone “${milestone.name}”? Its tasks will remain in the project without a milestone.`)) {
      return;
    }
    setMilestoneError("");
    setMilestoneDeletingId(milestone.id);
    try {
      await api.delete(`projects/milestones/${milestone.id}/`);
      await Promise.all([loadMilestones(), loadTasks()]);
    } catch (err) {
      console.error("Delete milestone error:", err);
      setMilestoneError("Unable to delete milestone. Please try again.");
    } finally {
      setMilestoneDeletingId(null);
    }
  };

  // ==========================================
  // GET PROJECT MILESTONES
  // ==========================================
  const getProjectMilestones = (projectId) => {
    return milestones.filter(
      (milestone) =>
        milestone.project === projectId
    );
  };

  // ==========================================
  // HANDLE TASK FORM CHANGE
  // ==========================================
  const handleTaskChange = (event) => {
    const { name, value } = event.target;

    setTaskForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ==========================================
  // OPEN TASK FORM
  // ==========================================
  const openTaskForm = (
    projectId,
    milestoneId
  ) => {
    setTaskError("");

    setTaskForm({
      project: String(projectId),
      milestone: String(milestoneId),
      title: "",
      description: "",
      assigned_to: "",
      status: "TODO",
      priority: "MEDIUM",
      start_date: "",
      due_date: "",
      estimated_hours: "",
    });

    setShowTaskForm(milestoneId);
  };

  // ==========================================
  // CLOSE TASK FORM
  // ==========================================
  const closeTaskForm = () => {
    setShowTaskForm(null);

    setTaskForm({
      project: "",
      milestone: "",
      title: "",
      description: "",
      assigned_to: "",
      status: "TODO",
      priority: "MEDIUM",
      start_date: "",
      due_date: "",
      estimated_hours: "",
    });

    setTaskError("");
  };

  // ==========================================
  // CLONE TASK
  // ==========================================
  const handleCloneTask = async (task) => {
    try {
      setCloneTaskError("");
      setCloningTaskId(task.id);
      await api.post(`projects/tasks/${task.id}/clone/`);
      await Promise.all([
        loadProjects(),
        loadTasks(),
        loadChecklistItems(),
        loadLabelAssignments(),
      ]);
    } catch (err) {
      console.error("Clone task error:", err);
      setCloneTaskError(
        err.response?.data?.detail ||
          "Unable to clone task. Please try again."
      );
    } finally {
      setCloningTaskId(null);
    }
  };

  const handleTaskStatusChange = async (task, status) => {
    setTaskStatusError("");
    setTaskStatusSavingId(task.id);

    try {
      const response = await api.patch(
        `projects/tasks/${task.id}/`,
        { status }
      );
      setTasks((current) =>
        current.map((item) =>
          item.id === task.id ? response.data : item
        )
      );
      await loadProjects();
    } catch (err) {
      console.error("Update task status error:", err);
      setTaskStatusError(
        err.response?.data?.detail ||
          "Unable to update task status. Please try again."
      );
    } finally {
      setTaskStatusSavingId(null);
    }
  };

  // ==========================================
  // CREATE TASK
  // ==========================================
  const handleCreateTask = async (event) => {
    event.preventDefault();

    setTaskError("");

    if (!taskForm.title.trim()) {
      setTaskError(
        "Task title is required."
      );
      return;
    }

    if (!taskForm.due_date) {
      setTaskError(
        "Task due date is required."
      );
      return;
    }

    try {
      setTaskSaving(true);

      const payload = {
        project: Number(
          taskForm.project
        ),
        milestone: Number(
          taskForm.milestone
        ),
        title: taskForm.title.trim(),
        description:
          taskForm.description,
        assigned_to:
          taskForm.assigned_to
            ? Number(
                taskForm.assigned_to
              )
            : null,
        status: taskForm.status,
        priority: taskForm.priority,
        start_date:
          taskForm.start_date || null,
        due_date:
          taskForm.due_date || null,
        estimated_hours:
          taskForm.estimated_hours ||
          "0",
      };

      await api.post(
        "projects/tasks/",
        payload
      );

      await Promise.all([loadTasks(), loadProjects()]);

      closeTaskForm();
    } catch (err) {
      console.error(
        "Create task error:",
        err
      );

      const data = err.response?.data;

      if (
        typeof data === "object" &&
        data !== null
      ) {
        const messages = Object.entries(
          data
        )
          .map(([field, message]) => {
            const text = Array.isArray(
              message
            )
              ? message.join(", ")
              : message;

            return `${field}: ${text}`;
          })
          .join(" | ");

        setTaskError(
          messages ||
            "Unable to create task."
        );
      } else {
        setTaskError(
          "Unable to create task."
        );
      }
    } finally {
      setTaskSaving(false);
    }
  };

  // ==========================================
  // GET MILESTONE TASKS
  // ==========================================
  const getMilestoneTasks = (milestoneId) => {
    return tasks.filter(
      (task) =>
        task.milestone === milestoneId
    );
  };


  // ==========================================
  // TIME TRACKING
  // ==========================================
  const handleTimeEntryChange = (event) => {
    const { name, value } = event.target;

    setTimeEntryForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const openTimeEntryForm = (taskId) => {
    setTimeEntryError("");
    setEditingTimeEntryId(null);

    setTimeEntryForm({
      task: taskId,
      date: new Date().toISOString().split("T")[0],
      hours: "",
      description: "",
    });

    setShowTimeEntryForm(taskId);
  };

  const openTimeEntryEditForm = (entry) => {
    setTimeEntryError("");
    setEditingTimeEntryId(entry.id);
    setTimeEntryForm({
      task: entry.task,
      date: entry.date,
      hours: String(entry.hours),
      description: entry.description || "",
    });
    setShowTimeEntryForm(Number(entry.task));
  };

  const closeTimeEntryForm = () => {
    setShowTimeEntryForm(null);
    setEditingTimeEntryId(null);
    setTimeEntryError("");
  };

  const getTaskTimeEntries = (taskId) => {
    return timeEntries.filter(
      (entry) => Number(entry.task) === Number(taskId)
    );
  };

  const getTaskTotalHours = (taskId) => {
    return getTaskTimeEntries(taskId).reduce(
      (total, entry) => total + Number(entry.hours || 0),
      0
    );
  };

  const handleCreateTimeEntry = async (event) => {
    event.preventDefault();

    setTimeEntryError("");

    if (!timeEntryForm.date) {
      setTimeEntryError("Date is required.");
      return;
    }

    if (
      !timeEntryForm.hours ||
      Number(timeEntryForm.hours) <= 0
    ) {
      setTimeEntryError("Hours must be greater than 0.");
      return;
    }

    try {
      setTimeEntrySaving(true);

      const payload = {
        task: Number(timeEntryForm.task),
        date: timeEntryForm.date,
        hours: timeEntryForm.hours,
        description: timeEntryForm.description,
      };

      if (editingTimeEntryId) {
        await api.patch(
          `projects/time-entries/${editingTimeEntryId}/`,
          payload
        );
      } else {
        await api.post("projects/time-entries/", payload);
      }

      await loadTimeEntries();
      closeTimeEntryForm();
    } catch (err) {
      console.error("Create time entry error:", err);

      const data = err.response?.data;

      if (
        typeof data === "object" &&
        data !== null
      ) {
        const messages = Object.entries(data)
          .map(([field, message]) => {
            const text = Array.isArray(message)
              ? message.join(", ")
              : message;

            return `${field}: ${text}`;
          })
          .join(" | ");

        setTimeEntryError(
          messages || "Unable to create time entry."
        );
      } else {
        setTimeEntryError(
          "Unable to create time entry."
        );
      }
    } finally {
      setTimeEntrySaving(false);
    }
  };

  const handleDeleteTimeEntry = async (entry) => {
    if (!window.confirm("Delete this time entry?")) return;
    setTimeEntryError("");
    setTimeEntryDeletingId(entry.id);
    try {
      await api.delete(`projects/time-entries/${entry.id}/`);
      await loadTimeEntries();
    } catch (err) {
      console.error("Delete time entry error:", err);
      setTimeEntryError("Unable to delete time entry. Please try again.");
    } finally {
      setTimeEntryDeletingId(null);
    }
  };

  // ==========================================
  // COMMENTS
  // ==========================================
  const handleCommentChange = (event) => {
    const { name, value } = event.target;

    setCommentForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const openCommentForm = (taskId) => {
    setCommentError("");

    setCommentForm({
      task: taskId,
      comment: "",
    });

    setShowCommentForm(taskId);
  };

  const closeCommentForm = () => {
    setShowCommentForm(null);
    setCommentError("");
    setSelectedMentions([]);
    setMentionSearch("");
    setShowMentionSuggestions(false);
  };

  const getTaskComments = (taskId) => {
    return comments.filter(
      (item) => Number(item.task) === Number(taskId)
    );
  };

  const handleCreateComment = async (event) => {
  event.preventDefault();

  setCommentError("");

  if (!commentForm.comment.trim()) {
    setCommentError("Comment cannot be empty.");
    return;
  }

  try {
    setCommentSaving(true);

    const response = await api.post(
      "projects/comments/",
      {
        task: Number(commentForm.task),
        comment: commentForm.comment.trim(),
      }
    );

    const createdComment = response.data;

    // Create mention records
    for (const mentionedUser of selectedMentions) {
      try {
        await api.post(
          "projects/comment-mentions/",
          {
            comment: createdComment.id,
            mentioned_user: mentionedUser.id,
          }
        );
      } catch (mentionError) {
        console.error(
          "Create comment mention error:",
          mentionError
        );
      }
    }

    await loadComments();

    setSelectedMentions([]);
    setMentionSearch("");
    setShowMentionSuggestions(false);

    closeCommentForm();
  } catch (err) {
    console.error("Create comment error:", err);

    const data = err.response?.data;

    if (
      typeof data === "object" &&
      data !== null
    ) {
      const messages = Object.entries(data)
        .map(([field, message]) => {
          const text = Array.isArray(message)
            ? message.join(", ")
            : message;

          return `${field}: ${text}`;
        })
        .join(" | ");

      setCommentError(
        messages || "Unable to create comment."
      );
    } else {
      setCommentError(
        "Unable to create comment."
      );
    }
  } finally {
    setCommentSaving(false);
  }
};



  const getTaskAttachments = (taskId) => {
    return attachments.filter(
      (item) => Number(item.task) === Number(taskId)
    );
  };

  const openAttachmentForm = (taskId) => {
    setAttachmentError("");
    setShowAttachmentForm(taskId);
  };

  const closeAttachmentForm = () => {
    setShowAttachmentForm(null);
    setAttachmentError("");
  };

  const formatFileSize = (bytes) => {
    if (!bytes) {
      return "0 B";
    }

    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    if (bytes < 1024 * 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };

  const handleAttachmentChange = async (event, taskId) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    setAttachmentError("");

    try {
      setAttachmentSaving(true);

      const formData = new FormData();
      formData.append("task", taskId);
      formData.append("file", file);

      await api.post(
        "projects/attachments/",
        formData
      );

      await loadAttachments();
      event.target.value = "";
      closeAttachmentForm();
    } catch (err) {
      console.error("Upload attachment error:", err);

      const data = err.response?.data;

      if (typeof data === "object" && data !== null) {
        const messages = Object.entries(data)
          .map(([field, message]) => {
            const text = Array.isArray(message)
              ? message.join(", ")
              : message;

            return `${field}: ${text}`;
          })
          .join(" | ");

        setAttachmentError(
          messages || "Unable to upload attachment."
        );
      } else {
        setAttachmentError(
          "Unable to upload attachment."
        );
      }
    } finally {
      setAttachmentSaving(false);
    }
  };


  const handleCommentChangeWithMention = (event) => {
    const value = event.target.value;

    handleCommentChange(event);

    const cursorPosition = event.target.selectionStart;
    const textBeforeCursor = value.slice(0, cursorPosition);

    const match = textBeforeCursor.match(/@([a-zA-Z0-9_]*)$/);

    if (match) {
      const search = match[1];

      setMentionSearch(search);
      setShowMentionSuggestions(true);

      loadMentionableUsers(search);
    } else {
      setMentionSearch("");
      setShowMentionSuggestions(false);
    }
  };



  const getTaskLabels = (taskId) => {
    const assignments = labelAssignments.filter(
      (assignment) =>
        Number(assignment.task) === Number(taskId)
    );
  
    return assignments
      .map((assignment) =>
        taskLabels.find(
          (label) =>
            Number(label.id) ===
            Number(assignment.label)
        )
      )
      .filter(Boolean);
  };


  // ==========================================
  // LOADING
  // ==========================================
  if (loading) {
    return (
      <p>Loading projects...</p>
    );
  }

  // ==========================================
  // ERROR
  // ==========================================
  if (error) {
    return (
      <div className="dashboard-error">
        {error}
      </div>
    );
  }

  // ==========================================
  // PAGE
  // ==========================================
  return (
    <div className="projects-page">

      {/* ======================================
          PAGE HEADER
      ======================================= */}
      <div className="dashboard-header">
        <div>
          <h2>Projects</h2>

          <p>
            Manage projects, teams, milestones,
            tasks, deadlines and progress.
          </p>
        </div>

        {canCreateProjects && (
          <button
            className="primary-button"
            onClick={() => {
              setShowForm(
                (previous) => !previous
              );
              setFormError("");
            }}
          >
            {showForm
              ? "✕ Close"
              : "+ New Project"}
          </button>
        )}
      </div>

      {/* ======================================
          CREATE PROJECT FORM
      ======================================= */}
      {canCreateProjects && showForm && (
        <div className="dashboard-card project-form-card">

          <div className="card-header">
            <h3>
              Create New Project
            </h3>
          </div>

          {formError && (
            <div className="dashboard-error">
              {formError}
            </div>
          )}

          <form
            onSubmit={
              handleCreateProject
            }
          >
            <div className="form-grid">

              <div className="form-group">
                <label>
                  Project Name *
                </label>

                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="e.g. HR Portal Development"
                />
              </div>

              <div className="form-group">
                <label>
                  Project Code *
                </label>

                <input
                  type="text"
                  name="code"
                  value={form.code}
                  onChange={handleChange}
                  placeholder="e.g. HRP-002"
                />
              </div>

              <div className="form-group">
                <label>
                  Client
                </label>

                <select
                  name="client"
                  value={form.client}
                  onChange={handleChange}
                >
                  <option value="">
                    Select client
                  </option>

                  {clients.map((client) => (
                    <option
                      key={client.id}
                      value={client.id}
                    >
                      {client.company || client.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>
                  Budget
                </label>

                <input
                  type="number"
                  name="budget"
                  min="0"
                  step="0.01"
                  value={form.budget}
                  onChange={handleChange}
                  placeholder="0.00"
                />
              </div>

              <div className="form-group">
                <label>
                  Start Date
                </label>

                <input
                  type="date"
                  name="start_date"
                  value={form.start_date}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label>
                  Deadline
                </label>

                <input
                  type="date"
                  name="deadline"
                  value={form.deadline}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label>
                  Status
                </label>

                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                >
                  <option value="PLANNING">
                    Planning
                  </option>

                  <option value="IN_PROGRESS">
                    In Progress
                  </option>

                  <option value="ON_HOLD">
                    On Hold
                  </option>

                  <option value="COMPLETED">
                    Completed
                  </option>

                  <option value="CANCELLED">
                    Cancelled
                  </option>
                </select>
              </div>

              <div className="form-group">
                <label>Progress</label>
                <p className="form-help-text">
                  Progress is calculated from completed project tasks.
                </p>
              </div>

              <div
                className="form-group"
                style={{
                  gridColumn:
                    "1 / -1",
                }}
              >
                <label>
                  Description
                </label>

                <textarea
                  name="description"
                  value={
                    form.description
                  }
                  onChange={
                    handleChange
                  }
                  rows="4"
                  placeholder="Describe the project..."
                />
              </div>

              <div className="form-group">
                <label>
                  Project Manager *
                </label>

                <select
                  name="project_manager"
                  value={
                    form.project_manager
                  }
                  onChange={
                    handleChange
                  }
                >
                  <option value="">
                    Select project manager
                  </option>

                  {employees.map(
                    (employee) => (
                      <option
                        key={
                          employee.id
                        }
                        value={
                          employee.user_id
                        }
                      >
                        {employee.name} (
                        {
                          employee.employee_code
                        }
                        )
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="form-group">
                <label>
                  Team Members
                </label>

                <div className="team-member-add-row">

                  <select
                    value={
                      form.selectedMember ||
                      ""
                    }
                    onChange={(
                      event
                    ) =>
                      setForm(
                        (previous) => ({
                          ...previous,
                          selectedMember:
                            event
                              .target
                              .value,
                        })
                      )
                    }
                  >
                    <option value="">
                      Select employee
                    </option>

                    {employees
                      .filter(
                        (employee) =>
                          !form.members.includes(
                            employee.user_id
                          )
                      )
                      .map(
                        (employee) => (
                          <option
                            key={
                              employee.id
                            }
                            value={
                              employee.user_id
                            }
                          >
                            {employee.name} (
                            {
                              employee.employee_code
                            }
                            )
                          </option>
                        )
                      )}
                  </select>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={
                      handleAddMember
                    }
                  >
                    + Add
                  </button>
                </div>

                {form.members.length >
                  0 && (
                  <div className="selected-team-members">

                    <span className="selected-members-title">
                      Selected Team
                      Members
                    </span>

                    {form.members.map(
                      (userId) => {
                        const employee =
                          employees.find(
                            (item) =>
                              item.user_id ===
                              userId
                          );

                        if (!employee) {
                          return null;
                        }

                        return (
                          <div
                            className="selected-team-member"
                            key={
                              employee.id
                            }
                          >
                            <div>
                              <strong>
                                {
                                  employee.name
                                }
                              </strong>

                              <small>
                                {
                                  employee.employee_code
                                }
                              </small>
                            </div>

                            <button
                              type="button"
                              className="remove-member-button"
                              onClick={() =>
                                handleRemoveMember(
                                  userId
                                )
                              }
                            >
                              Remove
                            </button>
                          </div>
                        );
                      }
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="form-actions">

              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving
                  ? "Creating..."
                  : "Create Project"}
              </button>

            </div>
          </form>
        </div>
      )}

      {/* ======================================
          PROJECT LIST
      ======================================= */}
      {projects.length === 0 ? (
        <div className="dashboard-card">
          <p>
            No projects found.
          </p>
        </div>
      ) : (
        <div className="projects-grid">

          {projects.map(
            (project) => {
              const projectMilestones =
                getProjectMilestones(
                  project.id
                );

              return (
                <div
                  className="dashboard-card"
                  key={project.id}
                >

                  {/* PROJECT HEADER */}
                  <div className="project-card-header">

                    <div>
                      <h3 className="project-title">
                        {project.name}
                      </h3>

                      <span className="project-code">
                        {project.code}
                      </span>
                    </div>

                    <span
                      className={`project-status ${project.status}`}
                    >
                      {project.status.replaceAll(
                        "_",
                        " "
                      )}
                    </span>
                  </div>

                  {/* DESCRIPTION */}
                  <p className="project-description">
                    {project.description ||
                      "No description available."}
                  </p>

                  {/* PROJECT INFORMATION */}
                  <div className="project-info-grid">

                    <div>
                      <span>
                        Client
                      </span>

                      <strong>
                        {project.client_details
                          ? (
                              project.client_details.company ||
                              project.client_details.name ||
                              "-"
                            )
                          : "-"}
                      </strong>
                    </div>

                    <div>
                      <span>
                        Deadline
                      </span>

                      <strong>
                        {
                          project.deadline ||
                          "-"
                        }
                      </strong>
                    </div>

                    <div>
                      <span>
                        Budget
                      </span>

                      <strong>
                        ₹
                        {Number(
                          project.budget
                        ).toLocaleString(
                          "en-IN"
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>
                        Team Members
                      </span>

                      <strong>
                        {
                          project.members
                            ?.length || 0
                        }
                      </strong>
                    </div>

                  </div>

                  {/* PROGRESS */}
                  <div className="project-progress">

                    <div className="project-progress-header">
                      <span>
                        Progress
                      </span>

                      <strong>
                        {
                          project.progress
                        }
                        %
                      </strong>
                    </div>

                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${project.progress}%`,
                        }}
                      />
                    </div>

                  </div>

                  {/* ==================================
                      RECURRING TASKS
                  =================================== */}
                  <div className="project-recurring-tasks">
                    <div className="project-recurring-tasks-header">
                      <div>
                        <h4>Recurring Tasks</h4>
                        <span>
                          {getProjectRecurringTasks(project.id).length} recurring task
                          {getProjectRecurringTasks(project.id).length !== 1 ? "s" : ""}
                        </span>
                      </div>
                      {canManageProject(project) && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() =>
                            showRecurringTaskForm && Number(recurringTaskForm.project) === Number(project.id)
                              ? closeRecurringTaskForm()
                              : openRecurringTaskForm(project.id)
                          }
                        >
                          {showRecurringTaskForm && Number(recurringTaskForm.project) === Number(project.id) ? "✕ Close" : "+ Add"}
                        </button>
                      )}
                    </div>

                    {canManageProject(project) && showRecurringTaskForm && Number(recurringTaskForm.project) === Number(project.id) && (
                      <form className="recurring-task-form" onSubmit={handleCreateRecurringTask}>
                        {recurringTaskError && <div className="dashboard-error">{recurringTaskError}</div>}
                        <div className="form-grid">
                          <div className="form-group">
                            <label>Title *</label>
                            <input type="text" name="title" value={recurringTaskForm.title} onChange={handleRecurringTaskChange} placeholder="e.g. Weekly project status update" />
                          </div>
                          <div className="form-group">
                            <label>Assigned To</label>
                            <select name="assigned_to" value={recurringTaskForm.assigned_to} onChange={handleRecurringTaskChange}>
                              <option value="">Unassigned</option>
                              {getProjectEmployees(recurringTaskForm.project).map((employee) => (
                                <option key={employee.user_id} value={employee.user_id}>
                                  {employee.name} ({employee.employee_code})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="form-group">
                            <label>Frequency *</label>
                            <select name="frequency" value={recurringTaskForm.frequency} onChange={handleRecurringTaskChange}>
                              <option value="DAILY">Daily</option>
                              <option value="WEEKLY">Weekly</option>
                              <option value="MONTHLY">Monthly</option>
                              <option value="YEARLY">Yearly</option>
                            </select>
                          </div>
                          <div className="form-group">
                            <label>Next Run *</label>
                            <input type="date" name="next_run" value={recurringTaskForm.next_run} onChange={handleRecurringTaskChange} />
                          </div>
                          <div className="form-group">
                            <label>End Date</label>
                            <input type="date" name="end_date" value={recurringTaskForm.end_date} onChange={handleRecurringTaskChange} />
                          </div>
                          <div className="form-group">
                            <label>Status</label>
                            <select name="is_active" value={recurringTaskForm.is_active ? "true" : "false"} onChange={(event) => setRecurringTaskForm((current) => ({ ...current, is_active: event.target.value === "true" }))}>
                              <option value="true">Active</option>
                              <option value="false">Inactive</option>
                            </select>
                          </div>
                          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                            <label>Description</label>
                            <textarea name="description" rows="3" value={recurringTaskForm.description} onChange={handleRecurringTaskChange} placeholder="Describe what should be done each time..." />
                          </div>
                        </div>
                        <div className="form-actions">
                          <button type="button" className="secondary-button" onClick={closeRecurringTaskForm}>Cancel</button>
                          <button type="submit" className="primary-button" disabled={recurringTaskSaving}>
                            {recurringTaskSaving ? "Creating..." : "Create Recurring Task"}
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="recurring-task-list">
                      {getProjectRecurringTasks(project.id).length === 0 ? (
                        <div className="no-recurring-tasks">No recurring tasks yet.</div>
                      ) : (
                        getProjectRecurringTasks(project.id).map((task) => (
                          <div className="recurring-task-item" key={task.id}>
                            <div className="recurring-task-main">
                              <div className="recurring-task-title-row">
                                <strong>{task.title}</strong>
                                <span className={`recurring-task-active ${task.is_active ? "ACTIVE" : "INACTIVE"}`}>
                                  {task.is_active ? "Active" : "Inactive"}
                                </span>
                              </div>
                              {task.description && <p>{task.description}</p>}
                              <div className="recurring-task-meta">
                                <span><strong>Frequency:</strong> {task.frequency}</span>
                                <span><strong>Next run:</strong> {task.next_run || "-"}</span>
                                <span><strong>End date:</strong> {task.end_date || "-"}</span>
                                <span><strong>Assigned:</strong> {task.assigned_to_name || "Unassigned"}</span>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* ==================================
                      MILESTONES
                  =================================== */}
                  <div className="project-milestones">

                    <div className="project-milestones-header">
                      <div>
                        <h4>
                          Milestones
                        </h4>

                        <span>
                          {
                            projectMilestones.length
                          } milestone
                          {projectMilestones.length !==
                          1
                            ? "s"
                            : ""}
                        </span>
                      </div>

                      {canManageProject(project) && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() =>
                            showMilestoneForm === project.id
                              ? closeMilestoneForm()
                              : openMilestoneForm(project.id)
                          }
                        >
                          {showMilestoneForm === project.id ? "✕ Close" : "+ Add"}
                        </button>
                      )}
                    </div>

                    {/* ADD OR EDIT MILESTONE FORM */}
                    {canManageProject(project) &&
                      showMilestoneForm === project.id && (
                      <form
                        className="milestone-form"
                        onSubmit={
                          handleCreateMilestone
                        }
                      >

                        {milestoneError && (
                          <div className="dashboard-error">
                            {milestoneError}
                          </div>
                        )}

                        <div className="milestone-form-grid">

                          <div className="form-group">
                            <label>
                              Milestone Name *
                            </label>

                            <input
                              type="text"
                              name="name"
                              value={
                                milestoneForm.name
                              }
                              onChange={
                                handleMilestoneChange
                              }
                              placeholder="e.g. Project Setup"
                            />
                          </div>

                          <div className="form-group">
                            <label>
                              Status
                            </label>

                            <select
                              name="status"
                              value={
                                milestoneForm.status
                              }
                              onChange={
                                handleMilestoneChange
                              }
                            >
                              <option value="PENDING">
                                Pending
                              </option>

                              <option value="IN_PROGRESS">
                                In Progress
                              </option>

                              <option value="COMPLETED">
                                Completed
                              </option>
                            </select>
                          </div>

                          <div className="form-group">
                            <label>
                              Start Date
                            </label>

                            <input
                              type="date"
                              name="start_date"
                              value={
                                milestoneForm.start_date
                              }
                              onChange={
                                handleMilestoneChange
                              }
                            />
                          </div>

                          <div className="form-group">
                            <label>
                              Due Date *
                            </label>

                            <input
                              type="date"
                              name="due_date"
                              value={
                                milestoneForm.due_date
                              }
                              onChange={
                                handleMilestoneChange
                              }
                            />
                          </div>

                          <div
                            className="form-group"
                            style={{
                              gridColumn:
                                "1 / -1",
                            }}
                          >
                            <label>
                              Description
                            </label>

                            <textarea
                              name="description"
                              value={
                                milestoneForm.description
                              }
                              onChange={
                                handleMilestoneChange
                              }
                              rows="3"
                              placeholder="Describe this milestone..."
                            />
                          </div>

                        </div>

                        <div className="form-actions">

                          <button
                            type="button"
                            className="secondary-button"
                            onClick={
                              closeMilestoneForm
                            }
                          >
                            Cancel
                          </button>

                          <button
                            type="submit"
                            className="primary-button"
                            disabled={
                              milestoneSaving
                            }
                          >
                            {milestoneSaving
                              ? (editingMilestoneId ? "Saving..." : "Adding...")
                              : (editingMilestoneId ? "Save Milestone" : "Add Milestone")}
                          </button>

                        </div>
                      </form>
                    )}

                    {/* MILESTONE LIST */}
                    {projectMilestones.length ===
                    0 ? (
                      <div className="no-milestones">
                        <span>
                          No milestones yet.
                        </span>
                      </div>
                    ) : (
                      <div className="milestone-list">

                        {projectMilestones.map(
                          (milestone) => {
                            const milestoneTasks =
                              getMilestoneTasks(
                                milestone.id
                              );

                            return (
                              <div
                                className="milestone-item"
                                key={
                                  milestone.id
                                }
                              >

                                <div className="milestone-item-main">

                                  {/* MILESTONE TITLE */}
                                  <div className="milestone-item-title-row">

                                    <strong>
                                      {
                                        milestone.name
                                      }
                                    </strong>

                                    {canManageProject(project) && (
                                      <div className="milestone-item-actions">
                                        <button
                                          type="button"
                                          className="secondary-button"
                                          onClick={() => openMilestoneEditForm(milestone)}
                                          disabled={milestoneDeletingId === milestone.id}
                                        >
                                          Edit
                                        </button>
                                        <button
                                          type="button"
                                          className="secondary-button"
                                          onClick={() => handleDeleteMilestone(milestone)}
                                          disabled={milestoneDeletingId === milestone.id}
                                        >
                                          {milestoneDeletingId === milestone.id ? "Deleting..." : "Delete"}
                                        </button>
                                      </div>
                                    )}

                                    <span
                                      className={`milestone-status ${milestone.status}`}
                                    >
                                      {milestone.status.replaceAll(
                                        "_",
                                        " "
                                      )}
                                    </span>

                                  </div>

                                  {/* MILESTONE DESCRIPTION */}
                                  {milestone.description && (
                                    <p>
                                      {
                                        milestone.description
                                      }
                                    </p>
                                  )}

                                  {/* MILESTONE DATES */}
                                  <div className="milestone-dates">

                                    <span>
                                      <strong>
                                        Start:
                                      </strong>{" "}
                                      {
                                        milestone.start_date ||
                                        "-"
                                      }
                                    </span>

                                    <span>
                                      <strong>
                                        Due:
                                      </strong>{" "}
                                      {
                                        milestone.due_date ||
                                        "-"
                                      }
                                    </span>

                                  </div>

                                  {/* ==================================
                                      TASKS
                                  =================================== */}
                                  <div className="milestone-tasks">

                                    <div className="milestone-tasks-header">

                                      <div>
                                        <h5>
                                          Tasks
                                        </h5>

                                        <span>
                                          {
                                            milestoneTasks.length
                                          } task
                                          {milestoneTasks.length !==
                                          1
                                            ? "s"
                                            : ""}
                                        </span>
                                      </div>

                                      {canManageProject(project) && (
                                        <button
                                          type="button"
                                          className="secondary-button"
                                          onClick={() =>
                                            showTaskForm === milestone.id
                                              ? closeTaskForm()
                                              : openTaskForm(project.id, milestone.id)
                                          }
                                        >
                                          {showTaskForm === milestone.id ? "✕ Close" : "+ Add"}
                                        </button>
                                      )}

                                    </div>

                                    {/* ADD TASK FORM */}
                                    {canManageProject(project) &&
                                      showTaskForm === milestone.id && (
                                      <form
                                        className="task-form"
                                        onSubmit={
                                          handleCreateTask
                                        }
                                      >

                                        {taskError && (
                                          <div className="dashboard-error">
                                            {taskError}
                                          </div>
                                        )}

                                        <div className="task-form-grid">

                                          {/* TITLE */}
                                          <div className="form-group">
                                            <label>
                                              Task Title *
                                            </label>

                                            <input
                                              type="text"
                                              name="title"
                                              value={
                                                taskForm.title
                                              }
                                              onChange={
                                                handleTaskChange
                                              }
                                              placeholder="e.g. Configure Django settings"
                                            />
                                          </div>

                                          {/* ASSIGNED TO */}
                                          <div className="form-group">
                                            <label>
                                              Assigned To
                                            </label>

                                            <select
                                              name="assigned_to"
                                              value={
                                                taskForm.assigned_to
                                              }
                                              onChange={
                                                handleTaskChange
                                              }
                                            >
                                              <option value="">
                                                Unassigned
                                              </option>

                                              {getProjectEmployees(project.id).map(
                                                (
                                                  employee
                                                ) => (
                                                  <option
                                                    key={
                                                      employee.id
                                                    }
                                                    value={
                                                      employee.user_id
                                                    }
                                                  >
                                                    {
                                                      employee.name
                                                    }{" "}
                                                    (
                                                    {
                                                      employee.employee_code
                                                    }
                                                    )
                                                  </option>
                                                )
                                              )}
                                            </select>
                                          </div>

                                          {/* STATUS */}
                                          <div className="form-group">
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

                                              <option value="COMPLETED">
                                                Completed
                                              </option>

                                              <option value="CANCELLED">
                                                Cancelled
                                              </option>
                                            </select>
                                          </div>

                                          {/* PRIORITY */}
                                          <div className="form-group">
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

                                          {/* START DATE */}
                                          <div className="form-group">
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

                                          {/* DUE DATE */}
                                          <div className="form-group">
                                            <label>
                                              Due Date *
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

                                          {/* ESTIMATED HOURS */}
                                          <div className="form-group">
                                            <label>
                                              Estimated Hours
                                            </label>

                                            <input
                                              type="number"
                                              name="estimated_hours"
                                              min="0"
                                              step="0.25"
                                              value={
                                                taskForm.estimated_hours
                                              }
                                              onChange={
                                                handleTaskChange
                                              }
                                              placeholder="0.00"
                                            />
                                          </div>

                                          {/* DESCRIPTION */}
                                          <div
                                            className="form-group"
                                            style={{
                                              gridColumn:
                                                "1 / -1",
                                            }}
                                          >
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
                                              placeholder="Describe this task..."
                                            />
                                          </div>

                                        </div>

                                        <div className="form-actions">

                                          <button
                                            type="button"
                                            className="secondary-button"
                                            onClick={
                                              closeTaskForm
                                            }
                                          >
                                            Cancel
                                          </button>

                                          <button
                                            type="submit"
                                            className="primary-button"
                                            disabled={
                                              taskSaving
                                            }
                                          >
                                            {taskSaving
                                              ? "Adding..."
                                              : "Add Task"}
                                          </button>

                                        </div>

                                      </form>
                                    )}

                                    {/* TASK LIST */}
                                    {milestoneTasks.length ===
                                    0 ? (
                                      <div className="no-tasks">
                                        <span>
                                          No tasks yet.
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="task-list">

                                        {milestoneTasks.map(
                                          (task) => (
                                            <div
                                              className="task-item"
                                              key={
                                                task.id
                                              }
                                            >

                                              <div className="task-item-main">

                                                <div className="task-item-title-row">

                                                  <strong>
                                                    {
                                                      task.title
                                                    }
                                                  </strong>

                                                  {canManageProject(project) && (
                                                    <button
                                                      type="button"
                                                      className="secondary-button task-clone-button"
                                                      onClick={() => handleCloneTask(task)}
                                                      disabled={cloningTaskId === task.id}
                                                      aria-label={`Clone ${task.title}`}
                                                      title="Clone task"
                                                    >
                                                      {cloningTaskId === task.id ? "Cloning..." : "Clone"}
                                                    </button>
                                                  )}

                                                  <div className="task-badges">

                                                    <span
                                                      className={`task-priority ${task.priority}`}
                                                    >
                                                      {
                                                        task.priority
                                                      }
                                                    </span>

                                                    <select
                                                      className={`task-status ${task.status}`}
                                                      value={task.status}
                                                      onChange={(event) =>
                                                        handleTaskStatusChange(task, event.target.value)
                                                      }
                                                      disabled={
                                                        taskStatusSavingId === task.id ||
                                                        (!canManageProject(project) &&
                                                          Number(task.assigned_to) !== Number(user?.auth_user_id))
                                                      }
                                                      aria-label={`Status for ${task.title}`}
                                                    >
                                                      <option value="TODO">To Do</option>
                                                      <option value="IN_PROGRESS">In Progress</option>
                                                      <option value="REVIEW">Review</option>
                                                      <option value="COMPLETED">Completed</option>
                                                      <option value="CANCELLED">Cancelled</option>
                                                    </select>

                                                  </div>

                                                </div>

                                                {cloneTaskError && cloningTaskId === null && (
                                                  <div className="dashboard-error" role="alert">
                                                    {cloneTaskError}
                                                  </div>
                                                )}

                                                {taskStatusError && taskStatusSavingId === null && (
                                                  <div className="dashboard-error" role="alert">
                                                    {taskStatusError}
                                                  </div>
                                                )}

                                                {task.description && (
                                                  <p>
                                                    {
                                                      task.description
                                                    }
                                                  </p>
                                                )}

                                                <div className="task-meta">

                                                  <span>
                                                    <strong>
                                                      Assigned:
                                                    </strong>{" "}
                                                    {
                                                      task.assigned_to_name ||
                                                      "Unassigned"
                                                    }
                                                  </span>

                                                  <span>
                                                    <strong>
                                                      Due:
                                                    </strong>{" "}
                                                    {
                                                      task.due_date ||
                                                      "-"
                                                    }
                                                  </span>

                                                  <span>
                                                    <strong>
                                                      Hours:
                                                    </strong>{" "}
                                                    {
                                                      task.estimated_hours ||
                                                      "0"
                                                    }
                                                  </span>

                                                </div>


                                                                                                {/* ==================================
                                                    TASK LABELS
                                                =================================== */}
                                                <div className="task-label-section">

                                                  <div className="task-labels">
                                                    {getTaskLabels(task.id).length === 0 ? (
                                                      <span className="no-task-labels">
                                                        No labels
                                                      </span>
                                                    ) : (
                                                      getTaskLabels(task.id).map((label) => {
                                                        const assignment =
                                                          labelAssignments.find(
                                                            (item) =>
                                                              Number(item.task) ===
                                                                Number(task.id) &&
                                                              Number(item.label) ===
                                                                Number(label.id)
                                                          );

                                                        return (
                                                          <span
                                                            className="task-label"
                                                            key={label.id}
                                                          >
                                                            <Tag size={12} aria-hidden="true" /> {label.name}

                                                            {assignment && (
                                                              <button
                                                                type="button"
                                                                className="task-label-remove"
                                                                onClick={() =>
                                                                  handleRemoveLabel(
                                                                    assignment.id
                                                                  )
                                                                }
                                                                disabled={labelSaving}
                                                                title="Remove label"
                                                              >
                                                                ×
                                                              </button>
                                                            )}
                                                          </span>
                                                        );
                                                      })
                                                    )}
                                                  </div>

                                                  <button
                                                    type="button"
                                                    className="secondary-button task-label-button"
                                                    onClick={() =>
                                                      setShowLabelForm(
                                                        showLabelForm === task.id
                                                          ? null
                                                          : task.id
                                                      )
                                                    }
                                                  >
                                                    {showLabelForm === task.id
                                                      ? "✕ Close"
                                                      : "+ Add Label"}
                                                  </button>

                                                </div>

                                                {showLabelForm === task.id && (
                                                  <div className="task-label-form">

                                                    {labelError && (
                                                      <div className="dashboard-error">
                                                        {labelError}
                                                      </div>
                                                    )}

                                                    <div className="task-label-select-row">

                                                      <select
                                                        value={selectedLabelId}
                                                        onChange={(event) =>
                                                          setSelectedLabelId(
                                                            event.target.value
                                                          )
                                                        }
                                                        disabled={labelSaving}
                                                      >
                                                        <option value="">
                                                          Select a label
                                                        </option>

                                                        {taskLabels.map((label) => (
                                                          <option
                                                            key={label.id}
                                                            value={label.id}
                                                          >
                                                            {label.name}
                                                          </option>
                                                        ))}
                                                      </select>

                                                      <button
                                                        type="button"
                                                        className="primary-button"
                                                        onClick={() =>
                                                          handleAssignLabel(task.id)
                                                        }
                                                        disabled={labelSaving}
                                                      >
                                                        {labelSaving
                                                          ? "Adding..."
                                                          : "Assign"}
                                                      </button>

                                                    </div>

                                                    {canCreateProjects && (
                                                      <div className="create-label-row">

                                                      <input
                                                        type="text"
                                                        value={newLabelName}
                                                        onChange={(event) =>
                                                          setNewLabelName(
                                                            event.target.value
                                                          )
                                                        }
                                                        placeholder="Create new label..."
                                                        disabled={labelSaving}
                                                        onKeyDown={(event) => {
                                                          if (event.key === "Enter") {
                                                            handleCreateLabel();
                                                          }
                                                        }}
                                                      />

                                                      <button
                                                        type="button"
                                                        className="secondary-button"
                                                        onClick={
                                                          handleCreateLabel
                                                        }
                                                        disabled={labelSaving}
                                                      >
                                                        {labelSaving
                                                          ? "Creating..."
                                                          : "+ Create"}
                                                      </button>

                                                      </div>
                                                    )}

                                                  </div>
                                                )}


                                                {/* ==================================
                                                    TIME TRACKING
                                                =================================== */}
                                                <div className="task-time-tracking">
                                                  <div className="task-time-header">
                                                    <div>
                                                      <h6><Timer size={14} aria-hidden="true" /> Time Tracking</h6>
                                                      <span>
                                                        {getTaskTotalHours(task.id).toFixed(2)} hours logged
                                                      </span>
                                                    </div>

                                                    <button
                                                      type="button"
                                                      className="secondary-button"
                                                      onClick={() =>
                                                        showTimeEntryForm === task.id
                                                          ? closeTimeEntryForm()
                                                          : openTimeEntryForm(task.id)
                                                      }
                                                    >
                                                      {showTimeEntryForm === task.id
                                                        ? "✕ Close"
                                                        : "+ Add Time"}
                                                    </button>
                                                  </div>

                                                  {timeEntryError && showTimeEntryForm !== task.id && (
                                                    <div className="dashboard-error" role="alert">
                                                      {timeEntryError}
                                                    </div>
                                                  )}

                                                  {showTimeEntryForm === task.id && (
                                                    <form
                                                      className="time-entry-form"
                                                      onSubmit={handleCreateTimeEntry}
                                                    >
                                                      {timeEntryError && (
                                                        <div className="dashboard-error">
                                                          {timeEntryError}
                                                        </div>
                                                      )}

                                                      <div className="time-entry-form-grid">
                                                        <div className="form-group">
                                                          <label>Date *</label>
                                                          <input
                                                            type="date"
                                                            name="date"
                                                            value={timeEntryForm.date}
                                                            onChange={handleTimeEntryChange}
                                                            required
                                                          />
                                                        </div>

                                                        <div className="form-group">
                                                          <label>Hours *</label>
                                                          <input
                                                            type="number"
                                                            name="hours"
                                                            value={timeEntryForm.hours}
                                                            onChange={handleTimeEntryChange}
                                                            min="0.01"
                                                            step="0.01"
                                                            placeholder="e.g. 3.5"
                                                            required
                                                          />
                                                        </div>
                                                      </div>

                                                      <div className="form-group">
                                                        <label>Description</label>
                                                        <textarea
                                                          name="description"
                                                          value={timeEntryForm.description}
                                                          onChange={handleTimeEntryChange}
                                                          rows="3"
                                                          placeholder="What did you work on?"
                                                        />
                                                      </div>

                                                      <div className="form-actions">
                                                        <button
                                                          type="button"
                                                          className="secondary-button"
                                                          onClick={closeTimeEntryForm}
                                                        >
                                                          Cancel
                                                        </button>

                                                        <button
                                                          type="submit"
                                                          className="primary-button"
                                                          disabled={timeEntrySaving}
                                                        >
                                                          {timeEntrySaving
                                                            ? "Saving..."
                                                            : (editingTimeEntryId ? "Update Time" : "Save Time")}
                                                        </button>
                                                      </div>
                                                    </form>
                                                  )}

                                                  {getTaskTimeEntries(task.id).length === 0 ? (
                                                    <div className="no-time-entries">
                                                      No time entries yet.
                                                    </div>
                                                  ) : (
                                                    <div className="time-entry-list">
                                                      {getTaskTimeEntries(task.id).map(
                                                        (entry) => (
                                                          <div
                                                            className="time-entry-item"
                                                            key={entry.id}
                                                          >
                                                            <div className="time-entry-item-header">
                                                              <div>
                                                                <strong>
                                                                  {Number(entry.hours).toFixed(2)} hrs
                                                                </strong>
                                                                <span>
                                                                  {entry.date}
                                                                </span>
                                                              </div>

                                                              <span>
                                                                {entry.user_name || "Unknown user"}
                                                              </span>
                                                            </div>

                                                            {entry.can_edit && (
                                                              <div className="time-entry-item-actions">
                                                                <button
                                                                  type="button"
                                                                  className="secondary-button"
                                                                  onClick={() => openTimeEntryEditForm(entry)}
                                                                  disabled={timeEntryDeletingId === entry.id}
                                                                >
                                                                  Edit
                                                                </button>
                                                                <button
                                                                  type="button"
                                                                  className="secondary-button"
                                                                  onClick={() => handleDeleteTimeEntry(entry)}
                                                                  disabled={timeEntryDeletingId === entry.id}
                                                                >
                                                                  {timeEntryDeletingId === entry.id ? "Deleting..." : "Delete"}
                                                                </button>
                                                              </div>
                                                            )}

                                                            {entry.description && (
                                                              <p>{entry.description}</p>
                                                            )}
                                                          </div>
                                                        )
                                                      )}
                                                    </div>
                                                  )}
                                                </div>


                                                <div className="task-checklist">
                                                  <div className="task-checklist-header">
                                                    <div>
                                                      <h6><ListChecks size={14} aria-hidden="true" /> Checklist</h6>
                                                      <span>
                                                        {
                                                          getTaskChecklistItems(task.id).filter(
                                                            (item) => item.is_completed
                                                          ).length
                                                        }{" "}
                                                        / {getTaskChecklistItems(task.id).length} completed
                                                      </span>
                                                    </div>
                                                      
                                                    <span className="checklist-progress">
                                                      {getChecklistProgress(task.id)}%
                                                    </span>
                                                  </div>


                                                  <div className="checklist-add-form">
                                                    <input
                                                      type="text"
                                                      value={checklistTitle}
                                                      onChange={(event) =>
                                                        setChecklistTitle(event.target.value)
                                                      }
                                                      placeholder="Add a checklist item..."
                                                      disabled={checklistSaving}
                                                      onKeyDown={(event) => {
                                                        if (event.key === "Enter") {
                                                          handleAddChecklistItem(task.id);
                                                        }
                                                      }}
                                                    />

                                                    <button
                                                      type="button"
                                                      className="secondary-button"
                                                      onClick={() =>
                                                        handleAddChecklistItem(task.id)
                                                      }
                                                      disabled={checklistSaving}
                                                    >
                                                      {checklistSaving ? "Adding..." : "Add"}
                                                    </button>
                                                  </div>
                                                    
                                                  {checklistError && (
                                                    <div className="dashboard-error">
                                                      {checklistError}
                                                    </div>
                                                  )}
                                                      
                                                  {getTaskChecklistItems(task.id).length === 0 ? (
                                                    <div className="no-checklist">
                                                      No checklist items yet.
                                                    </div>
                                                  ) : (
                                                    <div className="checklist-list">
                                                      {getTaskChecklistItems(task.id).map((item) => (
                                                        <div
                                                          className="checklist-item"
                                                          key={item.id}
                                                        >
                                                          <label className="checklist-item-content">
                                                            <input
                                                              type="checkbox"
                                                              checked={item.is_completed}
                                                              onChange={() =>
                                                                handleChecklistToggle(item)
                                                              }
                                                            />
                                                        
                                                            <span
                                                              className={
                                                                item.is_completed
                                                                  ? "checklist-item-completed"
                                                                  : ""
                                                              }
                                                            >
                                                              {item.title}
                                                            </span>
                                                          </label>
                                                            
                                                          <button
                                                            type="button"
                                                            className="checklist-delete-button"
                                                            onClick={() =>
                                                              handleDeleteChecklistItem(item.id)
                                                            }
                                                            title="Delete checklist item"
                                                            aria-label="Delete checklist item"
                                                          >
                                                            <Trash2 size={14} aria-hidden="true" />
                                                          </button>
                                                        </div>
                                                      ))}
                                                    </div>
                                                  )}
                                                </div>

                                                {/* ==================================
                                                    COMMENTS
                                                =================================== */}
                                                <div className="task-comments">
                                                  <div className="task-comments-header">
                                                    <div>
                                                      <h6><MessageSquare size={14} aria-hidden="true" /> Comments</h6>
                                                      <span>
                                                        {getTaskComments(task.id).length} comment
                                                        {getTaskComments(task.id).length !== 1 ? "s" : ""}
                                                      </span>
                                                    </div>

                                                    <button
                                                      type="button"
                                                      className="secondary-button"
                                                      onClick={() =>
                                                        showCommentForm === task.id
                                                          ? closeCommentForm()
                                                          : openCommentForm(task.id)
                                                      }
                                                    >
                                                      {showCommentForm === task.id
                                                        ? "✕ Close"
                                                        : "+ Add Comment"}
                                                    </button>
                                                  </div>

                                                  {showCommentForm === task.id && (
                                                    <form
                                                      className="comment-form"
                                                      onSubmit={handleCreateComment}
                                                    >
                                                      {commentError && (
                                                        <div className="dashboard-error">
                                                          {commentError}
                                                        </div>
                                                      )}

                                                      <div className="form-group">
                                                        <label>Comment *</label>
                                                        <textarea
                                                          name="comment"
                                                          value={commentForm.comment}
                                                          onChange={handleCommentChangeWithMention}
                                                          rows="3"
                                                          placeholder="Write a comment..."
                                                          required
                                                        />
                                                        {showMentionSuggestions && mentionableUsers.length > 0 && (
                                                          <div className="mention-suggestions">
                                                            {mentionableUsers.map((user) => (
                                                              <button
                                                                type="button"
                                                                key={user.id}
                                                                className="mention-suggestion"
                                                                onClick={() => {
                                                                  const value = commentForm.comment;
                                                                  const cursorPosition =
                                                                    document.activeElement?.selectionStart ??
                                                                    value.length;
                                                                
                                                                  const textBeforeCursor =
                                                                    value.slice(0, cursorPosition);
                                                                
                                                                  const textAfterCursor =
                                                                    value.slice(cursorPosition);
                                                                
                                                                  const updatedBeforeCursor =
                                                                    textBeforeCursor.replace(
                                                                      /@([a-zA-Z0-9_]*)$/,
                                                                      `@${user.username} `
                                                                    );
                                                                  
                                                                  const updatedComment =
                                                                    updatedBeforeCursor + textAfterCursor;
                                                                  
                                                                  setCommentForm((current) => ({
                                                                    ...current,
                                                                    comment: updatedComment,
                                                                  }));
                                                                
                                                                  setSelectedMentions((current) => {
                                                                    if (current.some((item) => item.id === user.id)) {
                                                                      return current;
                                                                    }
                                                                  
                                                                    return [...current, user];
                                                                  });
                                                                
                                                                  setMentionSearch("");
                                                                  setShowMentionSuggestions(false);
                                                                }}
                                                              >
                                                                <strong>@{user.username}</strong>
                                                              
                                                                <span>
                                                                  {user.name}
                                                                </span>
                                                              </button>
                                                            ))}
                                                          </div>
                                                        )}
                                                      </div>

                                                      <div className="form-actions">
                                                        <button
                                                          type="button"
                                                          className="secondary-button"
                                                          onClick={closeCommentForm}
                                                        >
                                                          Cancel
                                                        </button>

                                                        <button
                                                          type="submit"
                                                          className="primary-button"
                                                          disabled={commentSaving}
                                                        >
                                                          {commentSaving
                                                            ? "Posting..."
                                                            : "Add Comment"}
                                                        </button>
                                                      </div>
                                                    </form>
                                                  )}

                                                  {getTaskComments(task.id).length === 0 ? (
                                                    <div className="no-comments">
                                                      No comments yet.
                                                    </div>
                                                  ) : (
                                                    <div className="comment-list">
                                                      {getTaskComments(task.id).map(
                                                        (item) => (
                                                          <div
                                                            className="comment-item"
                                                            key={item.id}
                                                          >
                                                            <div className="comment-item-header">
                                                              <strong>
                                                                {item.user_name || "Unknown user"}
                                                              </strong>
                                                              <span>
                                                                {new Date(item.created_at).toLocaleString(
                                                                  "en-IN",
                                                                  {
                                                                    dateStyle: "medium",
                                                                    timeStyle: "short",
                                                                  }
                                                                )}
                                                              </span>
                                                            </div>

                                                            <p>{item.comment}</p>
                                                          </div>
                                                        )
                                                      )}
                                                    </div>
                                                  )}


                                                  <div className="task-attachments">
                                                    <div className="task-attachments-header">
                                                      <div>
                                                        <h6><Paperclip size={14} aria-hidden="true" /> Attachments</h6>
                                                        <span>
                                                          {getTaskAttachments(task.id).length} file
                                                          {getTaskAttachments(task.id).length !== 1 ? "s" : ""}
                                                        </span>
                                                      </div>

                                                      <button
                                                        type="button"
                                                        className="secondary-button"
                                                        onClick={() =>
                                                          showAttachmentForm === task.id
                                                            ? closeAttachmentForm()
                                                            : openAttachmentForm(task.id)
                                                        }
                                                      >
                                                        {showAttachmentForm === task.id
                                                          ? "✕ Close"
                                                          : "+ Add Attachment"}
                                                      </button>
                                                    </div>
                                                        
                                                    {showAttachmentForm === task.id && (
                                                      <div className="attachment-form">
                                                        {attachmentError && (
                                                          <div className="dashboard-error">
                                                            {attachmentError}
                                                          </div>
                                                        )}

                                                        <div className="form-group">
                                                          <label>Select File</label>
                                                      
                                                          <input
                                                            type="file"
                                                            onChange={(event) =>
                                                              handleAttachmentChange(event, task.id)
                                                            }
                                                            disabled={attachmentSaving}
                                                          />

                                                          <small>
                                                            Select a file to upload to this task.
                                                          </small>
                                                        </div>
                                                          
                                                        {attachmentSaving && (
                                                          <div className="attachment-uploading">
                                                            Uploading file...
                                                          </div>
                                                        )}
                                                      </div>
                                                    )}

                                                    {getTaskAttachments(task.id).length === 0 ? (
                                                      <div className="no-attachments">
                                                        No attachments yet.
                                                      </div>
                                                    ) : (
                                                      <div className="attachment-list">
                                                        {getTaskAttachments(task.id).map((item) => (
                                                          <div
                                                            className="attachment-item"
                                                            key={item.id}
                                                          >
                                                            <div className="attachment-item-main">
                                                              <div className="attachment-file-icon">
                                                                <FileText size={16} aria-hidden="true" />
                                                              </div>
                                                        
                                                              <div className="attachment-file-info">
                                                                <a
                                                                  href={item.file}
                                                                  target="_blank"
                                                                  rel="noreferrer"
                                                                >
                                                                  {item.original_name}
                                                                </a>
                                                        
                                                                <span>
                                                                  {formatFileSize(item.file_size)}
                                                                  {" • "}
                                                                  Uploaded by{" "}
                                                                  {item.uploaded_by_name || "Unknown user"}
                                                                </span>
                                                              </div>
                                                            </div>
                                                        
                                                            <a
                                                              href={item.file}
                                                              target="_blank"
                                                              rel="noreferrer"
                                                              className="attachment-open-button"
                                                            >
                                                              Open
                                                            </a>
                                                          </div>
                                                        ))}
                                                      </div>
                                                    )}
                                                  </div>
                                                </div>

                                              </div>

                                            </div>
                                          )
                                        )}

                                      </div>
                                    )}

                                  </div>

                                </div>

                              </div>
                            );
                          }
                        )}

                      </div>
                    )}

                  </div>

                </div>
              );
            }
          )}

        </div>
      )}
    </div>
  );
}

export default Projects;
