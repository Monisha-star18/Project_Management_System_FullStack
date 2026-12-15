import { initializeDashboard } from "../utils/dashboard_utilities.js";
import TaskAPI from "../api/task_api.js";
import ProjectAllotmentAPI from "../api/project_allotment_api.js";

async function openTaskForm(project, task, context) 
{
  const { state, byId, openForm, isoDate, showError, showSuccess, reloadWorkspace } = context;
  if (!project || Number(project.lead_id) !== Number(state.user.employee_id)) {
    await showError(new Error("You can only manage tasks for projects you lead."), "Project access denied");
    return;
  }

  let members;
  try {
    const response = await ProjectAllotmentAPI.get_project_employees(project.project_id);
    members = response.members || [];
  } catch (error) {
    await showError(error, "Unable to load project members");
    return;
  }

  const options = [
    { value: "", label: "Choose a project member" },
    ...members.map((member) => ({
      value: member.employee_id,
      label: `${member.employee_name} · #${member.employee_id}`
    }))
  ];
  const updating = Boolean(task);
  const today = isoDate(new Date());
  const startDate = task?.start_date || today;
  // Preserve an existing past date until the user changes it.
  const startDateMin = updating && startDate < today ? startDate : today;
  const fields = [
    { name: "employee_id", label: "Assign to", type: "select", required: true, value: task?.employee_id || "", options },
    { name: "task_title", label: "Task title", required: true, maxLength: 150, value: task?.task_title || "" },
    { name: "description", label: "Description", type: "textarea", value: task?.description || "" },
    { name: "priority", label: "Priority", type: "select", required: true, value: task?.priority || "medium", options: [
      { value: "low", label: "Low" }, { value: "medium", label: "Medium" },
      { value: "high", label: "High" }, { value: "urgent", label: "Urgent" }
    ] },
    { name: "start_date", label: "Start date", type: "date", required: true, min: startDateMin, value: startDate },
    { name: "due_date", label: "Due date", type: "date", required: true, min: startDate, value: task?.due_date || isoDate(new Date(Date.now() + 7 * 86400000)) }
  ];

  openForm(updating ? "Update task" : "Create task", project.project_name, fields, updating ? "Save changes" : "Create task", async (values) => {
    if ((!updating || values.start_date !== task.start_date) && values.start_date < today) {
      throw new Error("Start date must be today or later.");
    }
    if (values.due_date < values.start_date) {
      throw new Error("Due date must be on or after the start date.");
    }
    const data = {
      ...values,
      employee_id: Number(values.employee_id),
      description: values.description.trim() || null
    };
    if (updating && values.start_date === task.start_date) delete data.start_date;
    if (updating) {
      await TaskAPI.update(task.task_id, data);
    } else {
      await TaskAPI.create(project.project_id, data);
    }
    await reloadWorkspace();
    await showSuccess(updating ? "Task updated" : "Task created", `${values.task_title} has been ${updating ? "updated" : "assigned"} successfully.`);
  });

  const startDateInput = byId("form-start_date");
  const dueDateInput = byId("form-due_date");
  startDateInput.addEventListener("change", () => {
    startDateInput.min = today;
    dueDateInput.min = startDateInput.value;
  });
}

//delete a task 
async function deleteTask(task, { state, confirmAction, reloadWorkspace, showError, showSuccess }) 
{
  const confirmed = await confirmAction(
    "Delete this task?", `"${task.task_title}" will be permanently removed.`, "Delete task"
  );

  if (!confirmed) return;

  try {
    await TaskAPI.delete(task.task_id);
    await reloadWorkspace();
    await showSuccess("Task deleted", `${task.task_title} has been removed.`);
  } 
  catch (error) {
    await showError(error);
  }
}

//Calculate dashboard metrics
function summaryMetrics({ state }) 
{
  const completed = state.tasks.filter((task) => task.status === "completed").length;
  const inProgress = state.tasks.filter((task) => task.status !== "completed").length;
  return [
    ["folder", "Projects", state.projects.length],
    ["list-check", "Total tasks", state.tasks.length],
    ["progress-check", "Completed", completed],
    ["clock-hour-4", "In progress", inProgress]
  ];
}

//actions available for each project
function projectActions(project, context) 
{
  const { state, openProjectForm, openTeamModal } = context;
  const actions = [
    {
      icon: "users",
      label: "View team members",
      ariaLabel: `View team members for ${project.project_name}`,
      onClick: () => openTeamModal(project)
    }
  ];
  if (Number(project.lead_id) !== Number(state.user.employee_id)) return actions;

  actions.unshift(
    {
      icon: "edit",
      label: "Edit project",
      ariaLabel: `Edit ${project.project_name}`,
      onClick: () => openProjectForm(project)
    },
    {
      icon: "square-rounded-plus",
      label: "Add task",
      ariaLabel: `Add task to ${project.project_name}`,
      onClick: () => openTaskForm(project, null, context)
    }
  );
  return actions;
}

//actions available for each task
function taskActions(task, project, context) 
{
  const { state } = context;
  if (Number(project?.lead_id) !== Number(state.user.employee_id)) return [];
  return [
    {
      icon: "edit",
      label: "Edit task",
      ariaLabel: `Edit ${task.task_title}`,
      onClick: () => openTaskForm(project, task, context)
    },
    {
      icon: "trash",
      label: "Delete task",
      ariaLabel: `Delete ${task.task_title}`,
      danger: true,
      onClick: () => deleteTask(task, context)
    }
  ];
}

//configuring and initializing the lead Dashboard
const dashboardConfig = {
  role: "team_lead",
  pageTitle: "Team Lead Dashboard",
  initialSection: "projects",
  summaryMetrics,
  pageActions: () => [],
  projectActions,
  taskActions
};

initializeDashboard(dashboardConfig);
