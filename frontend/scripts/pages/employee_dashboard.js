import { initializeDashboard } from "../utils/dashboard_utilities.js";
import { getTaskDeadlineState } from "../utils/task_deadline.js";
import TaskAPI from "../api/task_api.js";

function openProgressForm(task, { state, openForm, reloadWorkspace, showSuccess }) {
  openForm("Update task progress", task.task_title, [
    { name: "progress_percentage", label: "Progress (%)", type: "number", min: 0, max: 100, required: true, value: task.progress_percentage },
    { name: "status", label: "Status", type: "select", required: true, value: task.status, options: [
      { value: "todo", label: "To do" }, { value: "in_progress", label: "In progress" },
      { value: "on_hold", label: "On hold" }, { value: "completed", label: "Completed" }
    ] },
    { name: "remarks", label: "Remarks", type: "textarea", value: task.remarks || "" }
  ], "Update progress", async (values) => {
    const progress = Number(values.progress_percentage);
    if (values.status === "completed" && progress !== 100) throw new Error("Completed tasks must have 100% progress.");
    if (values.status !== "completed" && progress === 100) throw new Error("100% progress requires completed status.");
    await TaskAPI.update_progress(task.task_id, {
      progress_percentage: progress,
      status: values.status,
      remarks: values.remarks.trim() || null
    }, state.token);
    await reloadWorkspace();
    await showSuccess("Progress updated", `${task.task_title} is now ${progress}% complete.`);
  });
}

function renderEmployeeProfile({ byId, state, element, addEmployeeDetail, readable, dateLabel }) {
  const profile = byId("employeeProfileDetails");
  if (!profile || !state.user) return;

  const details = element("div", "employee-details");
  addEmployeeDetail(details, "Employee ID", `#${state.user.employee_id}`);
  addEmployeeDetail(details, "Full name", state.user.full_name);
  addEmployeeDetail(details, "Email", state.user.email);
  addEmployeeDetail(details, "Phone", state.user.phone);
  addEmployeeDetail(details, "Department", state.user.department);
  addEmployeeDetail(details, "Role", readable(state.user.role));
  addEmployeeDetail(details, "Joining date", state.user.joining_date ? dateLabel(state.user.joining_date) : "");
  profile.replaceChildren(details);
}

function renderEmployeeReports(context) {
  const { byId, state, element, metricCard, getTaskDeadlineState, newestFirst, dateLabel, statusBadge, emptyState } = context;
  const personal = byId("personalReportMetrics");
  const projectReports = byId("employeeProjectReports");
  if (!personal || !projectReports) return;

  const completed = state.tasks.filter((task) => task.status === "completed").length;
  const overdue = state.tasks.filter((task) => getTaskDeadlineState(task) === "overdue").length;
  const dueSoon = state.tasks.filter((task) => getTaskDeadlineState(task) === "due-soon").length;
  const completionRate = state.tasks.length ? (completed / state.tasks.length) * 100 : 0;
  personal.replaceChildren(
    metricCard("Total tasks", state.tasks.length),
    metricCard("Completed", completed),
    metricCard("Remaining (incl. on hold)", state.tasks.length - completed),
    metricCard("Overdue", overdue),
    metricCard("Due within 1 day", dueSoon),
    metricCard("Completion rate", `${completionRate.toFixed(1)}%`)
  );

  const reports = newestFirst(state.projects, "created_at", "project_id").map((project) => {
    const projectTasks = state.tasks.filter((task) => Number(task.project_id) === Number(project.project_id));
    const projectCompleted = projectTasks.filter((task) => task.status === "completed").length;
    const projectOverdue = projectTasks.filter((task) => getTaskDeadlineState(task) === "overdue").length;
    const projectDueSoon = projectTasks.filter((task) => getTaskDeadlineState(task) === "due-soon").length;
    const completion = projectTasks.length ? (projectCompleted / projectTasks.length) * 100 : 0;
    const card = element("article", "report-summary employee-project-report");
    const header = element("div", "report-summary__header");
    const title = element("div");
    title.append(
      element("h3", "report-summary__title", project.project_name),
      element("p", "report-summary__description", `${dateLabel(project.start_date)} – ${dateLabel(project.expected_end_date)}`)
    );
    header.append(title, statusBadge(project.status));
    const metrics = element("div", "report-metrics");
    metrics.append(
      metricCard("Your tasks", projectTasks.length),
      metricCard("Completed", projectCompleted),
      metricCard("Remaining", projectTasks.length - projectCompleted),
      metricCard("Overdue", projectOverdue),
      metricCard("Due within 1 day", projectDueSoon),
      metricCard("Completion rate", `${completion.toFixed(1)}%`)
    );
    card.append(header, metrics);
    return card;
  });

  projectReports.replaceChildren(
    ...(reports.length
      ? reports
      : [emptyState("folders", "No project reports yet", "Assigned project summaries will appear here.")])
  );
}

function renderEmployeeContent(context) {
  renderEmployeeProfile(context);
  renderEmployeeReports(context);
}

function summaryMetrics({ state }) {
  const completed = state.tasks.filter((task) => task.status === "completed").length;
  const overdue = state.tasks.filter((task) => getTaskDeadlineState(task) === "overdue").length;
  return [
    ["folder", "Projects", state.projects.length],
    ["list-check", "Total tasks", state.tasks.length],
    ["progress-check", "Completed", completed],
    ["alert-triangle", "Overdue", overdue]
  ];
}

function taskActions(task, _project, context) {
  const { state } = context;
  if (Number(task.employee_id) !== Number(state.user.employee_id)) return [];
  return [{
    icon: "adjustments",
    label: "Update task progress",
    ariaLabel: `Update ${task.task_title} progress`,
    onClick: () => openProgressForm(task, context)
  }];
}

const dashboardConfig = {
  role: "employee",
  pageTitle: "Employee Dashboard",
  initialSection: "tasks",
  summaryMetrics,
  pageActions: () => [],
  projectActions: () => [],
  taskActions,
  renderEmployeeContent,
  renderEmployeeReports
};

initializeDashboard(dashboardConfig);
