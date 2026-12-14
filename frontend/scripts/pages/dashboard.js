import AuthAPI from "../api/auth_api.js";
import EmployeeAPI from "../api/employee_api.js";
import ProjectAPI from "../api/project_api.js";
import ProjectAllotmentAPI from "../api/project_allotment_api.js";
import ReportAPI from "../api/report_api.js";
import TaskAPI from "../api/task_api.js";
import { showSweetAlert } from "../utils/sweet_alert.js";
import { getTaskDeadlineState } from "../utils/task_deadline.js";

const TASK_REQUEST_BATCH_SIZE = 5;
const ACTION_BUTTON_LABELS = {
  "Edit project": "Edit",
  "Add task": "Add task",
  "View team members": "Team",
  "Change project lead": "Change lead",
  "Delete project": "Delete",
  "Edit task": "Edit",
  "Delete task": "Delete",
  "Update task progress": "Update",
  "Edit employee details": "Edit",
  "Delete employee": "Delete",
  "Remove team member": "Remove"
};

const state = {
  token: sessionStorage.getItem("access_token"),
  user: null,
  employees: [],
  inactiveEmployees: [],
  projects: [],
  tasks: [],
  projectMembers: [],
  activeSection: "projects",
  submitForm: null,
  currentTeamProject: null,
  reportRequestId: 0
};

const modal = () => bootstrap.Modal.getOrCreateInstance(document.getElementById("formModal"));
const teamModal = () => bootstrap.Modal.getOrCreateInstance(document.getElementById("teamModal"));
const byId = (id) => document.getElementById(id);
const isAdmin = () => state.user?.role === "admin";
const isLead = () => state.user?.role === "team_lead";
const isEmployee = () => state.user?.role === "employee";
const visibleEmployees = () => state.employees.filter((employee) => employee.role !== "admin");

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function initializeTooltip(target) {
  if (!window.bootstrap?.Tooltip) return;
  window.bootstrap.Tooltip.getOrCreateInstance(target, {
    container: "body",
    placement: "top",
    trigger: "hover focus"
  });
}

function iconButton(iconName, label, onClick, danger = false, ariaLabel = label) {
  const button = element("button", `btn btn-icon${danger ? " btn-icon--danger" : ""}`);
  button.type = "button";
  button.setAttribute("aria-label", ariaLabel);
  button.title = label;
  initializeTooltip(button);
  const icon = element("i", `ti ti-${iconName}`);
  icon.setAttribute("aria-hidden", "true");
  button.append(icon, element("span", "btn-icon__label", ACTION_BUTTON_LABELS[label] || label));
  button.addEventListener("click", onClick);
  return button;
}

function errorMessage(error) {
  const response = error?.response?.data;
  const message = response?.message || response?.detail;
  if (Array.isArray(message)) {
    return message.map((item) => {
      const field = item.loc?.at(-1);
      const reason = item.msg || "Invalid input";
      return field ? `${readable(field)}: ${reason}` : reason;
    }).join("\n");
  }
  if (typeof message === "string" && message.trim()) return message;
  if (error?.code === "ECONNABORTED") return "The request timed out. Please try again.";
  if (!error?.response) return "Unable to reach the service. Check your connection and try again.";
  return error?.message || "Something went wrong. Please try again.";
}

async function showError(error, title = "Unable to complete action") {
  if (error?.response?.status === 409 && error?.config?.url?.includes("/employees")) {
    title = "Email or phone already registered";
  }
  await showSweetAlert({
    title,
    text: errorMessage(error),
    icon: "error",
    confirmButtonText: "Close"
  });
}

async function showSuccess(title, text) {
  await showSweetAlert({
    title,
    text,
    icon: "success",
    confirmButtonText: "Done"
  });
}

async function confirmAction(title, text, confirmButtonText = "Continue") {
  const result = await showSweetAlert({
    title,
    text,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText: "Cancel",
    reverseButtons: true,
    focusCancel: true
  });
  return result.isConfirmed;
}

function newestFirst(items, dateField, idField) {
  return [...items].sort((a, b) => {
    const dateDifference = new Date(b[dateField] || 0) - new Date(a[dateField] || 0);
    if (Number.isFinite(dateDifference) && dateDifference !== 0) return dateDifference;
    return Number(b[idField] || 0) - Number(a[idField] || 0);
  });
}

async function fetchAllProjects() {
  const projects = [];
  for (let page = 1; page <= 100; page += 1) {
    const batch = await ProjectAPI.get_all(state.token, page, 100);
    projects.push(...batch);
    if (batch.length < 100) break;
  }
  return newestFirst(projects, "created_at", "project_id");
}

async function fetchAllEmployees() {
  const firstPage = await EmployeeAPI.get_all(state.token, 1, 100);
  const employees = [...(firstPage.employees || [])];
  for (let page = 2; page <= (firstPage.pages || 1); page += 1) {
    const result = await EmployeeAPI.get_all(state.token, page, 100);
    employees.push(...(result.employees || []));
  }
  return employees.sort((a, b) => Number(b.employee_id) - Number(a.employee_id));
}

async function fetchAllInactiveEmployees() {
  const firstPage = await EmployeeAPI.get_inactive(state.token, 1, 100);
  const employees = [...(firstPage.employees || [])];
  for (let page = 2; page <= (firstPage.pages || 1); page += 1) {
    const result = await EmployeeAPI.get_inactive(state.token, page, 100);
    employees.push(...(result.employees || []));
  }
  return employees.sort((a, b) => Number(b.employee_id) - Number(a.employee_id));
}

async function fetchTasks() {
  if (isEmployee()) {
    return newestFirst(await TaskAPI.get_my_tasks(state.token), "created_at", "task_id");
  }

  const taskGroups = [];
  for (let index = 0; index < state.projects.length; index += TASK_REQUEST_BATCH_SIZE) {
    const projectBatch = state.projects.slice(index, index + TASK_REQUEST_BATCH_SIZE);
    const results = await Promise.all(
      projectBatch.map((project) => TaskAPI.get_project_tasks(project.project_id, state.token))
    );
    taskGroups.push(...results);
  }
  return newestFirst(taskGroups.flat(), "created_at", "task_id");
}

async function fetchAllProjectMembers() {
  const memberGroups = [];
  for (let index = 0; index < state.projects.length; index += TASK_REQUEST_BATCH_SIZE) {
    const projectBatch = state.projects.slice(index, index + TASK_REQUEST_BATCH_SIZE);
    const results = await Promise.all(
      projectBatch.map((project) => ProjectAllotmentAPI.get_project_employees(project.project_id, state.token))
    );
    memberGroups.push(...results.map((result) => result.members || []));
  }
  return memberGroups.flat();
}

async function loadWorkspace() {
  const [projects, employees, inactiveEmployees] = await Promise.all([
    fetchAllProjects(),
    isEmployee() ? Promise.resolve([]) : fetchAllEmployees(),
    isAdmin() ? fetchAllInactiveEmployees() : Promise.resolve([])
  ]);
  state.projects = projects;
  state.employees = employees;
  state.inactiveEmployees = inactiveEmployees;
  const [tasks, projectMembers] = await Promise.all([
    fetchTasks(),
    isAdmin() ? fetchAllProjectMembers() : Promise.resolve([])
  ]);
  state.tasks = tasks;
  state.projectMembers = projectMembers;
}

function createSummaryCard(iconName, label, value) {
  const card = element("article", "summary-card");
  const iconWrap = element("span", "summary-card__icon");
  const icon = element("i", `ti ti-${iconName}`);
  icon.setAttribute("aria-hidden", "true");
  iconWrap.append(icon);
  const content = element("div");
  content.append(element("div", "summary-card__label", label));
  content.append(element("div", "summary-card__value", String(value)));
  card.append(iconWrap, content);
  return card;
}

function renderSummary() {
  const openTasks = state.tasks.filter((task) => task.status !== "completed").length;
  const completedTasks = state.tasks.filter((task) => task.status === "completed").length;
  const overdueTasks = state.tasks.filter((task) => getTaskDeadlineState(task) === "overdue").length;
  const cards = [
    createSummaryCard("folder", "Projects", state.projects.length),
    createSummaryCard("list-check", "Total tasks", state.tasks.length),
    createSummaryCard("progress-check", "Completed", completedTasks),
    createSummaryCard(
      isAdmin() ? "users" : isEmployee() ? "alert-triangle" : "clock-hour-4",
      isAdmin() ? "Active people" : isEmployee() ? "Overdue" : "In progress",
      isAdmin() ? visibleEmployees().length : isEmployee() ? overdueTasks : openTasks
    )
  ];
  byId("summaryCards").replaceChildren(...cards);
}

function readable(value) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusBadge(status) {
  return element("span", `status-pill status-pill--${status}`, readable(status));
}

function emptyState(iconName, heading, detail) {
  const stateNode = element("div", "empty-state");
  const icon = element("i", `ti ti-${iconName}`);
  icon.setAttribute("aria-hidden", "true");
  stateNode.append(icon, element("strong", "", heading), element("span", "", detail));
  return stateNode;
}

function personName(employeeId) {
  if (Number(employeeId) === Number(state.user?.employee_id)) return state.user.full_name;
  const employee = state.employees.find((person) => Number(person.employee_id) === Number(employeeId));
  return employee?.full_name || `Employee #${employeeId}`;
}

function dateLabel(dateValue) {
  if (!dateValue) return "No date";
  const date = new Date(`${dateValue}T00:00:00`);
  return Number.isNaN(date.getTime()) ? String(dateValue) : date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function actionButton(label, action, iconName = null) {
  const button = element("button", "btn btn-brand");
  button.type = "button";
  if (iconName) {
    const icon = element("i", `ti ti-${iconName}`);
    icon.setAttribute("aria-hidden", "true");
    button.append(icon);
  }
  button.append(document.createTextNode(label));
  button.addEventListener("click", action);
  return button;
}

function renderPageActions() {
  const actions = byId("pageActions");
  actions.replaceChildren();

  if (state.activeSection === "projects" && isAdmin()) {
    actions.append(actionButton("New project", () => openProjectForm(), "plus"));
  }
  if (state.activeSection === "employees" && isAdmin()) {
    actions.append(actionButton("Add employee", () => openEmployeeForm(), "user-plus"));
  }
}

function renderProjects() {
  const container = byId("projectList");
  const query = byId("projectSearch").value.trim().toLowerCase();
  const projects = newestFirst(state.projects, "created_at", "project_id")
    .filter((project) => `${project.project_name} ${project.project_description || ""}`.toLowerCase().includes(query));

  if (!projects.length) {
    container.replaceChildren(emptyState(
      "folders",
      query ? "No matching projects" : isLead() || isEmployee() ? "No projects assigned yet" : "No projects yet",
      query ? "Try a different search." : isLead() || isEmployee() ? "Projects assigned to you will appear here." : "Projects you can access will appear here."
    ));
    return;
  }

  const cards = projects.map((project) => {
    const card = element("article", "project-card");
    const top = element("div", "project-card__top");
    const title = element("h3", "project-card__title", project.project_name);
    top.append(title, statusBadge(project.status));

    const description = element("p", "project-card__description", project.project_description || "No project description provided.");
    const dates = element("div", "project-card__dates", `${dateLabel(project.start_date)} – ${dateLabel(project.expected_end_date)}`);

    const footer = element("div", "project-card__footer");
    footer.append(element("span", "project-card__lead", isEmployee() ? "Assigned to you" : `Lead: ${personName(project.lead_id)}`));
    const actions = element("div", "project-card__actions");
    const isAssignedLead = isLead() && Number(project.lead_id) === Number(state.user.employee_id);
    if (isAdmin() || isAssignedLead) {
      actions.append(iconButton("edit", "Edit project", () => openProjectForm(project), false, `Edit ${project.project_name}`));
    }
    if (isAssignedLead) {
      actions.append(iconButton("square-rounded-plus", "Add task", () => openTaskForm(project), false, `Add task to ${project.project_name}`));
    }
    if (!isEmployee()) {
      actions.append(iconButton("users", "View team members", () => openTeamModal(project), false, `View team members for ${project.project_name}`));
    }
    if (isAdmin()) {
      actions.append(iconButton("user-cog", "Change project lead", () => openLeadChangeForm(project), false, `Change lead for ${project.project_name}`));
    }
    if (isAdmin()) {
      actions.append(iconButton("trash", "Delete project", () => deleteProject(project), true, `Delete ${project.project_name}`));
    }
    footer.append(actions);
    card.append(top, description, dates, footer);
    return card;
  });
  container.replaceChildren(...cards);
}

function renderTasks() {
  const body = byId("taskList");
  const query = byId("taskSearch")?.value.trim().toLowerCase() || "";
  const projectFilter = byId("taskProjectFilter")?.value || "";
  const priorityFilter = byId("taskPriorityFilter")?.value || "";
  const statusFilter = byId("taskStatusFilter")?.value || "";
  const tasks = newestFirst(state.tasks, "created_at", "task_id").filter((task) => {
    const project = state.projects.find((item) => Number(item.project_id) === Number(task.project_id));
    const searchText = `${task.task_title} ${project?.project_name || ""} ${personName(task.employee_id)}`.toLowerCase();
    return searchText.includes(query)
      && (!projectFilter || String(task.project_id) === projectFilter)
      && (!priorityFilter || task.priority === priorityFilter)
      && (!statusFilter || task.status === statusFilter);
  });

  if (!tasks.length) {
    body.replaceChildren();
    const row = element("tr");
    const cell = element("td");
    cell.colSpan = 7;
    const hasFilters = query || projectFilter || priorityFilter || statusFilter;
    cell.append(emptyState("checkbox", hasFilters ? "No matching tasks" : "No tasks yet", hasFilters ? "Adjust or clear your filters." : isEmployee() ? "Tasks assigned to you will appear here." : "Tasks assigned to your workspace will appear here."));
    row.append(cell);
    body.append(row);
    return;
  }

  const rows = tasks.map((task) => {
    const row = element("tr");
    const deadlineState = getTaskDeadlineState(task);
    if (deadlineState) row.classList.add(`task-row--${deadlineState}`);
    const titleCell = element("td");
    titleCell.append(element("span", "task-title", task.task_title), element("span", "task-subtitle", personName(task.employee_id)));
    const project = state.projects.find((item) => Number(item.project_id) === Number(task.project_id));
    const projectCell = element("td", "", project?.project_name || `Project #${task.project_id}`);
    const priority = element("td");
    priority.append(element("span", `priority-pill priority-pill--${task.priority}`, readable(task.priority)));
    const status = element("td");
    status.append(statusBadge(task.status));
    const progress = element("td");
    const track = element("div", "progress-track");
    const bar = element("div", "progress-track__bar");
    bar.style.width = `${Math.max(0, Math.min(100, Number(task.progress_percentage) || 0))}%`;
    track.append(bar);
    progress.append(track, element("span", "progress-label", `${task.progress_percentage}%`));
    const due = element("td");
    due.append(element("span", "task-due-date", dateLabel(task.due_date)));
    if (deadlineState) {
      due.append(element(
        "span",
        `deadline-badge deadline-badge--${deadlineState}`,
        deadlineState === "overdue" ? "Overdue" : "Due soon"
      ));
    }
    const actionCell = element("td");
    const actions = element("div", "row-actions");
    if (isLead() && Number(project?.lead_id) === Number(state.user.employee_id)) {
      actions.append(iconButton("edit", "Edit task", () => openTaskForm(project, task), false, `Edit ${task.task_title}`));
      actions.append(iconButton("trash", "Delete task", () => deleteTask(task), true, `Delete ${task.task_title}`));
    } else if (isEmployee() && Number(task.employee_id) === Number(state.user.employee_id)) {
      actions.append(iconButton("adjustments", "Update task progress", () => openProgressForm(task), false, `Update ${task.task_title} progress`));
    }
    actionCell.append(actions);
    row.append(titleCell, projectCell, priority, status, progress, due, actionCell);
    return row;
  });
  body.replaceChildren(...rows);
}

function populateFilter(selectId, options) {
  const select = byId(selectId);
  if (!select) return;
  const selected = select.value;
  select.replaceChildren(...options.map(({ value, label }) => {
    const option = element("option", "", label);
    option.value = value;
    return option;
  }));
  if (options.some((option) => option.value === selected)) select.value = selected;
}

function renderTaskFilters() {
  const projects = newestFirst(state.projects, "created_at", "project_id");
  populateFilter("taskProjectFilter", [
    { value: "", label: "All projects" },
    ...projects.map((project) => ({ value: String(project.project_id), label: project.project_name }))
  ]);
}

function renderEmployees() {
  const body = byId("employeeList");
  const query = byId("employeeSearch").value.trim().toLowerCase();
  const employees = visibleEmployees().filter((employee) =>
    `${employee.full_name} ${employee.email} ${employee.department} ${employee.employee_id}`.toLowerCase().includes(query)
  );
  if (!employees.length) {
    body.replaceChildren();
    const row = element("tr");
    const cell = element("td");
    cell.colSpan = 6;
    cell.append(emptyState("users", query ? "No matching people" : "No employees found", "Try changing the search."));
    row.append(cell);
    body.append(row);
    return;
  }

  body.replaceChildren(...employees.map((employee) => {
    const row = element("tr");
    const nameCell = element("td");
    nameCell.append(element("span", "person-name", employee.full_name), element("span", "person-email", employee.email));
    const idCell = element("td", "", `#${employee.employee_id}`);
    const departmentCell = element("td", "", employee.department);
    const roleCell = element("td", "", readable(employee.role));
    const assignmentCell = createEmployeeAssignmentCell(employee);
    const actionCell = element("td");
    const actions = element("div", "row-actions");
    const viewButton = element("button", "btn btn-outline-brand btn-sm", "View more");
    viewButton.type = "button";
    viewButton.addEventListener("click", () => showEmployeeDetails(employee));
    actions.append(viewButton);
    actions.append(iconButton("edit", "Edit employee details", () => openEmployeeForm(employee), false, `Edit ${employee.full_name}`));
    actions.append(iconButton("trash", "Delete employee", () => deleteEmployee(employee), true, `Delete ${employee.full_name}`));
    actionCell.append(actions);
    row.append(nameCell, idCell, departmentCell, roleCell, assignmentCell, actionCell);
    return row;
  }));
}

function employeeAssignments(employee) {
  const employeeId = Number(employee.employee_id);
  const projectIds = new Set(state.projectMembers
    .filter((member) => Number(member.employee_id) === employeeId)
    .map((member) => Number(member.project_id)));
  state.projects.forEach((project) => {
    if (Number(project.lead_id) === employeeId) projectIds.add(Number(project.project_id));
  });

  return {
    projects: state.projects.filter((project) => projectIds.has(Number(project.project_id))),
    tasks: state.tasks.filter((task) => Number(task.employee_id) === employeeId)
  };
}

function createEmployeeAssignmentCell(employee) {
  const cell = element("td");
  const assignments = employeeAssignments(employee);
  if (!assignments.projects.length && !assignments.tasks.length) {
    cell.append(element("span", "status-pill status-pill--completed", "Free"));
    return cell;
  }
  const projectLabel = assignments.projects.length === 1 ? "project" : "projects";
  const taskLabel = assignments.tasks.length === 1 ? "task" : "tasks";
  cell.append(
    element("span", "status-pill status-pill--started", "Assigned"),
    element("span", "person-assignment", `${assignments.projects.length} ${projectLabel} · ${assignments.tasks.length} ${taskLabel}`)
  );
  return cell;
}

function addEmployeeDetail(container, label, value) {
  const item = element("div", "employee-detail");
  item.append(element("span", "employee-detail__label", label));
  item.append(element("span", "employee-detail__value", value || "Not provided"));
  container.append(item);
}

function showEmployeeDetails(employee) {
  const body = byId("employeeDetailsBody");
  const details = element("div", "employee-details");
  addEmployeeDetail(details, "Employee ID", `#${employee.employee_id}`);
  addEmployeeDetail(details, "Full name", employee.full_name);
  addEmployeeDetail(details, "Email", employee.email);
  addEmployeeDetail(details, "Phone", employee.phone);
  addEmployeeDetail(details, "Department", employee.department);
  addEmployeeDetail(details, "Role", readable(employee.role));
  addEmployeeDetail(details, "Joining date", employee.joining_date ? dateLabel(employee.joining_date) : "");

  const assignments = employeeAssignments(employee);
  const projects = element("section", "employee-details__section");
  projects.append(element("h3", "", "Projects and teams"));
  if (assignments.projects.length) {
    const projectList = element("ul", "employee-details__list");
    assignments.projects.forEach((project) => projectList.append(element("li", "", project.project_name)));
    projects.append(projectList);
  } else {
    projects.append(element("p", "employee-details__empty", "Not assigned to a project team."));
  }

  const tasks = element("section", "employee-details__section");
  tasks.append(element("h3", "", `Tasks (${assignments.tasks.length})`));
  if (assignments.tasks.length) {
    const taskList = element("ul", "employee-details__list");
    assignments.tasks.forEach((task) => {
      const project = state.projects.find((item) => Number(item.project_id) === Number(task.project_id));
      taskList.append(element("li", "", `${task.task_title} · ${project?.project_name || "Project"} · ${readable(task.status)}`));
    });
    tasks.append(taskList);
  } else {
    tasks.append(element("p", "employee-details__empty", "No tasks assigned."));
  }

  body.replaceChildren(details, projects, tasks);
  bootstrap.Modal.getOrCreateInstance(byId("employeeDetailsModal")).show();
}

function reportProjectOptions() {
  const select = byId("reportProjectSelect");
  const selectedProjectId = select.value;
  const projects = newestFirst(state.projects, "created_at", "project_id");
  select.replaceChildren();

  if (!projects.length) {
    state.reportRequestId += 1;
    const option = element("option", "", "No projects available");
    option.value = "";
    select.append(option);
    select.disabled = true;
    byId("refreshReportButton").disabled = true;
    byId("reportResult").replaceChildren(emptyState("chart-dots-3", "No projects available", "Create a project before viewing a report."));
    return;
  }

  projects.forEach((project) => {
    const option = element("option", "", project.project_name);
    option.value = String(project.project_id);
    select.append(option);
  });
  select.disabled = false;
  byId("refreshReportButton").disabled = false;
  select.value = projects.some((project) => String(project.project_id) === selectedProjectId)
    ? selectedProjectId
    : String(projects[0].project_id);
}

function metricCard(label, value) {
  const card = element("article", "report-metric");
  card.append(element("div", "report-metric__label", label));
  card.append(element("div", "report-metric__value", String(value)));
  return card;
}

function renderReport(report) {
  const project = report.project;
  const result = byId("reportResult");
  const summary = element("article", "report-summary");
  const header = element("div", "report-summary__header");
  const titleGroup = element("div");
  titleGroup.append(
    element("h3", "report-summary__title", project.project_name),
    element("p", "report-summary__description", `${dateLabel(project.start_date)} – ${dateLabel(project.expected_end_date)}`)
  );
  header.append(titleGroup, statusBadge(project.status));

  const completion = Number(report.completion_percentage) || 0;
  const overallProgress = Number(report.overall_progress_percentage) || 0;
  const metrics = element("div", "report-metrics");
  metrics.append(
    metricCard("Team members", report.total_employees),
    metricCard("Total tasks", report.total_tasks),
    metricCard("Completed tasks", report.completed_tasks),
    metricCard("Task completion", `${completion.toFixed(1)}%`)
  );

  const progress = element("div", "report-progress");
  const progressHeading = element("div", "report-progress__heading");
  progressHeading.append(
    element("span", "", "Average task progress"),
    element("span", "", `${overallProgress.toFixed(1)}%`)
  );
  const track = element("div", "progress-track");
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", "Average task progress");
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
  track.setAttribute("aria-valuenow", String(Math.max(0, Math.min(100, overallProgress))));
  const bar = element("div", "report-progress__bar");
  bar.style.width = `${Math.max(0, Math.min(100, overallProgress))}%`;
  track.append(bar);
  progress.append(progressHeading, track);

  summary.append(header, metrics, progress);
  result.replaceChildren(summary);
}

function renderEmployeeProfile() {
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

function renderEmployeeReports() {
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

  if (!reports.length) {
    projectReports.replaceChildren(emptyState("folders", "No project reports yet", "Assigned project summaries will appear here."));
  } else {
    projectReports.replaceChildren(...reports);
  }
}

async function loadSelectedReport() {
  if (isEmployee()) {
    renderEmployeeReports();
    return;
  }
  if (!byId("reportProjectSelect") || !byId("refreshReportButton") || !byId("reportResult")) return;
  const projectId = Number(byId("reportProjectSelect").value);
  if (!projectId) return;

  const requestId = ++state.reportRequestId;
  const button = byId("refreshReportButton");
  button.disabled = true;
  button.textContent = "Loading report…";
  byId("reportResult").replaceChildren(emptyState("loader-2", "Loading report", "Fetching the latest project metrics."));
  try {
    const report = await ReportAPI.get_project_report(projectId, state.token);
    if (requestId === state.reportRequestId && projectId === Number(byId("reportProjectSelect").value)) {
      renderReport(report);
    }
  } catch (error) {
    if (requestId === state.reportRequestId) {
      byId("reportResult").replaceChildren(emptyState("alert-circle", "Report unavailable", "Check your access and try again."));
      await showError(error, "Unable to load project report");
    }
  } finally {
    if (requestId === state.reportRequestId) {
      button.disabled = false;
      button.replaceChildren();
      const icon = element("i", "ti ti-refresh");
      icon.setAttribute("aria-hidden", "true");
      button.append(icon, document.createTextNode(" Refresh report"));
    }
  }
}

function renderWorkspace() {
  renderSummary();
  renderProjects();
  renderTaskFilters();
  renderTasks();
  if (isAdmin()) renderEmployees();
  renderEmployeeProfile();
  if (isEmployee()) renderEmployeeReports();
  else reportProjectOptions();
  renderPageActions();
  if (state.activeSection === "reports") loadSelectedReport();
}

function setSection(sectionName) {
  state.activeSection = sectionName;
  document.querySelectorAll(".workspace-nav__item").forEach((button) => {
    const selected = button.dataset.section === sectionName;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-current", selected ? "page" : "false");
  });
  document.querySelectorAll(".workspace-panel").forEach((panel) => {
    const selected = panel.id === `${sectionName}Panel`;
    panel.hidden = !selected;
    panel.classList.toggle("is-visible", selected);
  });
  const descriptions = {
    projects: ["Projects", "Track delivery, ownership and timelines."],
    tasks: ["Your tasks", isEmployee() ? "Update the progress of work assigned to you." : "Review the latest work across your projects."],
    employees: ["People", "Manage employees, roles and access."],
    reports: [isEmployee() ? "Your reports" : "Project reports", isEmployee() ? "Review your task progress and assigned project summaries." : "Review delivery progress, completed work and team size."],
    profile: ["My profile", "Your employee account details."]
  };
  if (!descriptions[sectionName]) return;
  byId("pageTitle").textContent = descriptions[sectionName][0];
  byId("pageDescription").textContent = descriptions[sectionName][1];
  renderPageActions();
  if (sectionName === "reports") loadSelectedReport();
}

function addField(container, definition) {
  const wrapper = element("div", definition.fullWidth ? "form-field form-field--full" : "form-field");
  const id = `form-${definition.name}`;
  const label = element("label", "form-label", definition.label);
  label.htmlFor = id;
  const field = definition.type === "select" ? document.createElement("select") :
    definition.type === "textarea" ? document.createElement("textarea") : document.createElement("input");
  field.className = definition.type === "select" ? "form-select" : "form-control";
  field.id = id;
  field.name = definition.name;
  if (definition.type !== "select" && definition.type !== "textarea") field.type = definition.type || "text";
  if (definition.type === "textarea") field.rows = 3;
  if (definition.required) field.required = true;
  if (definition.minLength) field.minLength = definition.minLength;
  if (definition.maxLength) field.maxLength = definition.maxLength;
  if (definition.min !== undefined) field.min = definition.min;
  if (definition.max !== undefined) field.max = definition.max;
  if (definition.placeholder) field.placeholder = definition.placeholder;
  if (definition.options) {
    definition.options.forEach((option) => {
      const optionNode = element("option", "", option.label);
      optionNode.value = String(option.value);
      field.append(optionNode);
    });
  }
  if (definition.value !== undefined && definition.value !== null) field.value = String(definition.value);
  if (definition.help) {
    const help = element("div", "form-text", definition.help);
    wrapper.append(label, field, help);
  } else {
    wrapper.append(label, field);
  }
  container.append(wrapper);
  return field;
}

function openForm(title, eyebrow, fields, submitLabel, onSubmit) {
  byId("formModalTitle").textContent = title;
  byId("formModalEyebrow").textContent = eyebrow;
  byId("formSubmitButton").textContent = submitLabel;
  const container = byId("formModalFields");
  container.replaceChildren();
  const inputs = new Map();
  fields.forEach((field) => inputs.set(field.name, addField(container, field)));
  state.submitForm = onSubmit;
  const form = byId("actionForm");
  form.dataset.fields = JSON.stringify(fields.map((field) => field.name));
  setupFormValidation(form, fields);
  modal().show();
  return inputs;
}

function setupFormValidation(form, fields) {
  const $ = window.jQuery;
  if (!$?.validator) {
    form.noValidate = false;
    return;
  }

  if (!$.validator.methods.phoneDigits) {
    $.validator.addMethod("phoneDigits", function (value, element) {
      return this.optional(element) || /^\d{10}$/.test(value);
    }, "Enter a 10-digit phone number.");
  }
  if (!$.validator.methods.passwordCharacters) {
    $.validator.addMethod("passwordCharacters", function (value, element) {
      return this.optional(element) || /^[A-Za-z0-9@$!%*?&]+$/.test(value);
    }, "Use only letters, numbers, or @$!%*?&.");
  }
  if (!$.validator.methods.pastDate) {
    $.validator.addMethod("pastDate", function (value, element) {
      return this.optional(element) || (/^\d{4}-\d{2}-\d{2}$/.test(value) && value < isoDate(new Date()));
    }, "Joining date must be before today.");
  }

  $(form).off(".validate").removeData("validator").removeData("unobtrusiveValidation");
  form.noValidate = true;
  const rules = {};
  const messages = {};

  fields.forEach((field) => {
    const fieldRules = {};
    const fieldMessages = {};
    if (field.required) {
      fieldRules.required = true;
      fieldMessages.required = `${field.label} is required.`;
    }
    if (field.type === "email") {
      fieldRules.email = true;
      fieldMessages.email = "Enter a valid email address.";
    }
    if (field.type === "date") {
      fieldRules.dateISO = true;
      fieldMessages.dateISO = "Enter a valid date.";
    }
    if (field.type === "number") {
      fieldRules.number = true;
      fieldMessages.number = "Enter a valid number.";
    }
    if (field.minLength) {
      fieldRules.minlength = field.minLength;
      fieldMessages.minlength = `Enter at least ${field.minLength} characters.`;
    }
    if (field.maxLength) {
      fieldRules.maxlength = field.maxLength;
      fieldMessages.maxlength = `Enter no more than ${field.maxLength} characters.`;
    }
    if (field.min !== undefined && field.type === "number") {
      fieldRules.min = field.min;
      fieldMessages.min = `Enter a value of at least ${field.min}.`;
    }
    if (field.max !== undefined && field.type === "number") {
      fieldRules.max = field.max;
      fieldMessages.max = `Enter a value no greater than ${field.max}.`;
    }
    if (field.name === "phone") {
      fieldRules.phoneDigits = true;
    }
    if (field.name === "password") {
      fieldRules.passwordCharacters = true;
    }
    if (field.name === "joining_date") {
      fieldRules.pastDate = true;
      fieldMessages.pastDate = "Joining date must be before today.";
    }
    if (Object.keys(fieldRules).length) {
      rules[field.name] = fieldRules;
      messages[field.name] = fieldMessages;
    }
  });

  $(form).validate({
    errorElement: "small",
    errorClass: "field-error",
    rules,
    messages,
    errorPlacement(error, input) {
      error.insertAfter(input);
    },
    highlight(input) {
      input.classList.add("is-invalid");
    },
    unhighlight(input) {
      input.classList.remove("is-invalid");
    }
  });
}

function readFormValues(form) {
  const values = {};
  JSON.parse(form.dataset.fields || "[]").forEach((name) => {
    const field = form.elements.namedItem(name);
    values[name] = field.value;
  });
  return values;
}

function isoDate(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function employeeOptions(selectedId) {
  const options = [{ value: "", label: "Choose an employee" }];
  state.employees.forEach((employee) => {
    options.push({
      value: employee.employee_id,
      label: `${employee.full_name} · #${employee.employee_id}`
    });
  });
  if (selectedId && !options.some((option) => Number(option.value) === Number(selectedId))) {
    options.push({ value: selectedId, label: `Employee #${selectedId}` });
  }
  return options;
}

function projectLeadOptions(selectedId) {
  const leads = state.employees.filter((employee) => employee.role === "team_lead");
  const options = [{ value: "", label: "Choose a team lead" }];
  leads.forEach((employee) => options.push({
    value: employee.employee_id,
    label: `${employee.full_name} · #${employee.employee_id}`
  }));
  if (selectedId && !options.some((option) => Number(option.value) === Number(selectedId))) {
    options.push({ value: selectedId, label: `Team lead #${selectedId}` });
  }
  return options;
}

function renderTeamMembers(project, members) {
  const memberList = byId("teamMemberList");
  byId("teamMemberCount").textContent = `${members.length} ${members.length === 1 ? "member" : "members"} on this project`;

  if (!members.length) {
    memberList.replaceChildren(emptyState("users", "No team members", "There are no active members assigned to this project."));
  } else {
    memberList.replaceChildren(...members.map((member) => {
      const row = element("div", "team-member");
      const identity = element("div", "team-member__identity");
      identity.append(
        element("span", "team-member__name", member.employee_name),
        element("span", "team-member__role", `${readable(member.role)} · #${member.employee_id}`)
      );
      row.append(identity);
      if (Number(member.employee_id) === Number(project.lead_id)) {
        row.append(element("span", "status-pill status-pill--started", "Project lead"));
      } else if (isLead() && Number(project.lead_id) === Number(state.user.employee_id)) {
        row.append(iconButton("user-minus", "Remove team member", () => removeProjectMember(project, member), true, `Remove ${member.employee_name}`));
      }
      return row;
    }));
  }

  const select = byId("teamMemberSelect");
  const assignedIds = new Set(members.map((member) => Number(member.employee_id)));
  const availableEmployees = visibleEmployees().filter((employee) =>
    !assignedIds.has(Number(employee.employee_id))
  );
  select.replaceChildren();
  const placeholder = element("option", "", availableEmployees.length ? "Choose an employee" : "No available employees");
  placeholder.value = "";
  select.append(placeholder);
  availableEmployees.forEach((employee) => {
    const option = element("option", "", `${employee.full_name} · ${readable(employee.role)}`);
    option.value = String(employee.employee_id);
    select.append(option);
  });
  select.disabled = !availableEmployees.length;
  byId("addTeamMemberButton").disabled = !availableEmployees.length || !select.value;
  byId("teamAccessNote").textContent = isLead()
    ? "Removing a member also permanently removes their tasks from this project."
    : "Only the assigned project lead can change team membership.";
}

async function refreshTeamMembers(project) {
  const result = await ProjectAllotmentAPI.get_project_employees(project.project_id, state.token);
  renderTeamMembers(project, result.members || []);
}

async function openTeamModal(project) {
  state.currentTeamProject = project;
  byId("teamModalTitle").textContent = project.project_name;
  byId("teamMemberCount").textContent = "Loading project members…";
  byId("teamMemberList").replaceChildren(emptyState("loader-2", "Loading team", "Fetching active project members."));
  byId("addTeamMemberForm").hidden = !isLead() || Number(project.lead_id) !== Number(state.user.employee_id);
  byId("teamMemberSelect").disabled = true;
  byId("addTeamMemberButton").disabled = true;
  teamModal().show();
  try {
    await refreshTeamMembers(project);
  } catch (error) {
    byId("teamMemberList").replaceChildren(emptyState("alert-circle", "Unable to load team", "Try reopening the team panel."));
    await showError(error, "Unable to load project members");
  }
}

async function addProjectMember(event) {
  event.preventDefault();
  const project = state.currentTeamProject;
  const employeeId = Number(byId("teamMemberSelect").value);
  if (!project) {
    await showError(new Error("Select a project before adding a team member."));
    return;
  }
  if (!employeeId) {
    await showSweetAlert({
      title: "Choose an employee",
      text: "Select an employee to add to this project team.",
      icon: "error",
      confirmButtonText: "Close"
    });
    return;
  }
  const employee = state.employees.find((item) => Number(item.employee_id) === employeeId);
  const confirmed = await confirmAction(
    "Add this team member?",
    `${employee?.full_name || `Employee #${employeeId}`} will be added to "${project.project_name}".`,
    "Add member"
  );
  if (!confirmed) return;

  const button = byId("addTeamMemberButton");
  button.disabled = true;
  try {
    await ProjectAllotmentAPI.add_employee(project.project_id, { employee_id: employeeId }, state.token);
    await loadWorkspace();
    renderWorkspace();
    await refreshTeamMembers(project);
    await showSuccess("Member added", `${personName(employeeId)} has been added to ${project.project_name}.`);
  } catch (error) {
    await showError(error, "Unable to add project member");
  } finally {
    button.disabled = byId("teamMemberSelect").disabled || !byId("teamMemberSelect").value;
  }
}

async function removeProjectMember(project, member) {
  const confirmed = await confirmAction(
    "Remove this project member?",
    `${member.employee_name} and their tasks will be removed from "${project.project_name}".`,
    "Remove member"
  );
  if (!confirmed) return;

  try {
    await ProjectAllotmentAPI.remove_employee(project.project_id, member.employee_id, state.token);
    await loadWorkspace();
    renderWorkspace();
    await refreshTeamMembers(project);
    await showSuccess("Member removed", `${member.employee_name} and their project tasks have been removed.`);
  } catch (error) {
    await showError(error, "Unable to remove project member");
  }
}

function openLeadChangeForm(project) {
  const choices = projectLeadOptions().filter((option) =>
    option.value === "" || Number(option.value) !== Number(project.lead_id)
  );
  openForm("Change project lead", project.project_name, [
    { name: "lead_id", label: "New team lead", type: "select", required: true, options: choices },
    { name: "remark_on_remove", label: "Reason for changing the lead", type: "textarea", required: true, minLength: 10, maxLength: 100, help: "10–100 characters. This is recorded for the outgoing lead." }
  ], "Change lead", async (values) => {
    await ProjectAPI.change_lead(project.project_id, {
      lead_id: Number(values.lead_id),
      remark_on_remove: values.remark_on_remove.trim()
    }, state.token);
    await loadWorkspace();
    renderWorkspace();
    await showSuccess("Project lead changed", `${personName(values.lead_id)} is now leading ${project.project_name}.`);
  });
}

function openEmployeeForm(employee = null) {
  const updating = Boolean(employee);
  const latestJoiningDate = new Date();
  latestJoiningDate.setHours(0, 0, 0, 0);
  latestJoiningDate.setDate(latestJoiningDate.getDate() - 1);
  const fields = updating ? [
    { name: "full_name", label: "Full name", required: true, minLength: 3, maxLength: 50, value: employee.full_name },
    { name: "email", label: "Email address", type: "email", required: true, value: employee.email },
    { name: "phone", label: "Phone number", type: "tel", placeholder: "10-digit number", value: employee.phone || "" },
    { name: "department", label: "Department", type: "select", required: true, value: employee.department, options: [
      { value: "Unassigned", label: "Unassigned" }, { value: "IT", label: "IT" }, { value: "Finance", label: "Finance" }
    ] }
  ] : [
    { name: "full_name", label: "Full name", required: true, minLength: 3, maxLength: 50 },
    { name: "email", label: "Email address", type: "email", required: true },
    { name: "phone", label: "Phone number", type: "tel", placeholder: "10-digit number" },
    { name: "department", label: "Department", type: "select", required: true, options: [
      { value: "Unassigned", label: "Unassigned" }, { value: "IT", label: "IT" }, { value: "Finance", label: "Finance" }
    ] },
    { name: "role", label: "Role", type: "select", required: true, options: [
      { value: "employee", label: "Employee" }, { value: "team_lead", label: "Team lead" }
    ] },
    { name: "joining_date", label: "Joining date", type: "date", required: true, max: isoDate(latestJoiningDate), help: "Choose a date before today." },
    { name: "password", label: "Temporary password", type: "password", required: true, minLength: 8, maxLength: 16, help: "Use 8–16 letters, numbers or @$!%*?&." }
  ];

  openForm(updating ? "Update employee" : "Add employee", "PEOPLE", fields, updating ? "Save changes" : "Create employee", async (values) => {
    const data = { ...values };
    if (values.phone.trim()) {
      data.phone = values.phone.trim();
    } else if (updating) {
      delete data.phone;
    } else {
      data.phone = null;
    }
    if (updating) {
      await EmployeeAPI.update(employee.employee_id, data, state.token);
    } else {
      await EmployeeAPI.create(data, state.token);
    }
    await loadWorkspace();
    renderWorkspace();
    await showSuccess(updating ? "Employee updated" : "Employee created", `${values.full_name} has been ${updating ? "updated" : "added"} successfully.`);
  });
}

function openProjectForm(project = null) {
  const updating = Boolean(project);
  const fields = [
    { name: "project_name", label: "Project name", required: true, minLength: 3, maxLength: 100, value: project?.project_name || "" },
    { name: "project_description", label: "Description", type: "textarea", maxLength: 500, value: project?.project_description || "" },
    ...(updating ? [] : [{ name: "lead_id", label: "Team lead", type: "select", required: true, options: projectLeadOptions() }]),
    { name: "start_date", label: "Start date", type: "date", required: true, value: project?.start_date || isoDate(new Date()) },
    { name: "expected_end_date", label: "Expected end date", type: "date", required: true, value: project?.expected_end_date || isoDate(new Date(Date.now() + 14 * 86400000)) },
    ...(updating ? [{ name: "status", label: "Status", type: "select", required: true, value: project.status, options: [
      { value: "planning", label: "Planning" }, { value: "started", label: "Started" }, { value: "pending", label: "Pending" },
      { value: "completed", label: "Completed" }, { value: "dropped", label: "Dropped" }
    ] }] : [])
  ];

  openForm(updating ? "Update project" : "Create project", "PROJECTS", fields, updating ? "Save changes" : "Create project", async (values) => {
    const startDate = Date.parse(`${values.start_date}T00:00:00Z`);
    const endDate = Date.parse(`${values.expected_end_date}T00:00:00Z`);
    if (endDate < startDate) {
      throw new Error("The expected end date must be on or after the start date.");
    }
    if (endDate - startDate < 7 * 86400000) {
      throw new Error("Project duration must be at least 7 days.");
    }
    const data = { ...values, project_description: values.project_description.trim() || null };
    if (updating) {
      delete data.lead_id;
      await ProjectAPI.update(project.project_id, data, state.token);
    } else {
      data.lead_id = Number(data.lead_id);
      await ProjectAPI.create(data, state.token);
    }
    await loadWorkspace();
    renderWorkspace();
    await showSuccess(updating ? "Project updated" : "Project created", `${values.project_name} is ready to go.`);
  });
}

async function openTaskForm(project, task = null) {
  if (!project) {
    await showError(new Error("The project for this task could not be found."));
    return;
  }
  if (isLead() && Number(project.lead_id) !== Number(state.user.employee_id)) {
    await showError(
      new Error("You can only create or update tasks for projects you lead."),
      "Project access denied"
    );
    return;
  }
  let members;
  try {
    const response = await ProjectAllotmentAPI.get_project_employees(project.project_id, state.token);
    members = response.members || [];
  } catch (error) {
    await showError(error, "Unable to load project members");
    return;
  }
  const options = [{ value: "", label: "Choose a project member" }];
  members.forEach((member) => options.push({
    value: member.employee_id,
    label: `${member.employee_name} · #${member.employee_id}`
  }));
  const updating = Boolean(task);
  const fields = [
    { name: "employee_id", label: "Assign to", type: "select", required: true, value: task?.employee_id || "", options },
    { name: "task_title", label: "Task title", required: true, maxLength: 150, value: task?.task_title || "" },
    { name: "description", label: "Description", type: "textarea", value: task?.description || "" },
    { name: "priority", label: "Priority", type: "select", required: true, value: task?.priority || "medium", options: [
      { value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }, { value: "urgent", label: "Urgent" }
    ] },
    { name: "start_date", label: "Start date", type: "date", required: true, value: task?.start_date || isoDate(new Date()) },
    { name: "due_date", label: "Due date", type: "date", required: true, value: task?.due_date || isoDate(new Date(Date.now() + 7 * 86400000)) }
  ];
  openForm(updating ? "Update task" : "Create task", project.project_name, fields, updating ? "Save changes" : "Create task", async (values) => {
    if (values.due_date < values.start_date) throw new Error("The due date must be on or after the start date.");
    const data = {
      ...values,
      employee_id: Number(values.employee_id),
      description: values.description.trim() || null
    };
    if (updating) {
      await TaskAPI.update(task.task_id, data, state.token);
    } else {
      await TaskAPI.create(project.project_id, data, state.token);
    }
    await loadWorkspace();
    renderWorkspace();
    await showSuccess(updating ? "Task updated" : "Task created", `${values.task_title} has been ${updating ? "updated" : "assigned"} successfully.`);
  });
}

function openProgressForm(task) {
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
    await loadWorkspace();
    renderWorkspace();
    await showSuccess("Progress updated", `${task.task_title} is now ${progress}% complete.`);
  });
}

async function deleteEmployee(employee) {
  const confirmed = await confirmAction("Delete this employee?", `${employee.full_name} will lose access. You can restore the account later.`, "Delete employee");
  if (!confirmed) return;
  try {
    await EmployeeAPI.delete(employee.employee_id, state.token);
    await loadWorkspace();
    renderWorkspace();
    await showSuccess("Employee deleted", `${employee.full_name}'s account has been deactivated.`);
  } catch (error) {
    await showError(error);
  }
}

async function restoreEmployee() {
  const restorableEmployees = state.inactiveEmployees.filter((employee) => employee.role !== "admin");
  if (!restorableEmployees.length) {
    await showSweetAlert({
      title: "No employees to restore",
      text: "Deleted employee accounts will appear here.",
      icon: "info",
      confirmButtonText: "Close"
    });
    return;
  }
  const employeeOptions = {};
  restorableEmployees.forEach((employee) => {
    employeeOptions[employee.employee_id] = `${employee.full_name} · #${employee.employee_id}`;
  });
  const input = await showSweetAlert({
    title: "Restore employee",
    text: "Choose a deactivated account to restore.",
    input: "select",
    inputOptions: employeeOptions,
    inputPlaceholder: "Select an employee",
    showCancelButton: true,
    confirmButtonText: "Continue",
    cancelButtonText: "Cancel",
    inputValidator: (value) => !value ? "Select an employee to continue." : undefined
  });
  if (!input.isConfirmed) return;
  const employeeId = Number(input.value);
  const employee = restorableEmployees.find((item) => Number(item.employee_id) === employeeId);
  const confirmed = await confirmAction("Restore this employee?", `${employee?.full_name || `Employee #${employeeId}`} will be able to sign in again.`, "Restore employee");
  if (!confirmed) return;
  try {
    await EmployeeAPI.restore(employeeId, state.token);
    await loadWorkspace();
    renderWorkspace();
    await showSuccess("Employee restored", `Employee #${employeeId} is active again.`);
  } catch (error) {
    await showError(error);
  }
}

async function deleteProject(project) {
  const confirmed = await confirmAction("Delete this project?", `"${project.project_name}" and its associated records may be permanently removed.`, "Delete project");
  if (!confirmed) return;
  try {
    await ProjectAPI.delete(project.project_id, state.token);
    await loadWorkspace();
    renderWorkspace();
    await showSuccess("Project deleted", `${project.project_name} has been removed.`);
  } catch (error) {
    await showError(error);
  }
}

async function deleteTask(task) {
  const confirmed = await confirmAction("Delete this task?", `"${task.task_title}" will be permanently removed.`, "Delete task");
  if (!confirmed) return;
  try {
    await TaskAPI.delete(task.task_id, state.token);
    await loadWorkspace();
    renderWorkspace();
    await showSuccess("Task deleted", `${task.task_title} has been removed.`);
  } catch (error) {
    await showError(error);
  }
}

async function runFormSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const isValid = window.jQuery?.validator
    ? window.jQuery(form).valid()
    : form.reportValidity();
  if (!isValid || typeof state.submitForm !== "function") return;
  const submitButton = byId("formSubmitButton");
  const confirmed = await confirmAction(
    "Confirm this change?",
    `Continue with "${submitButton.textContent.trim()}"?`,
    submitButton.textContent.trim()
  );
  if (!confirmed) return;
  submitButton.disabled = true;
  try {
    await state.submitForm(readFormValues(form));
    modal().hide();
  } catch (error) {
    await showError(error, "Unable to save changes");
  } finally {
    submitButton.disabled = false;
  }
}

function setUserDetails() {
  byId("accountName").textContent = state.user.full_name;
  byId("accountRole").textContent = readable(state.user.role);
  if (isEmployee()) byId("pageTitle").textContent = "Employee Dashboard";
  if (isLead() && document.body.dataset.dashboardRole === "team_lead") {
    byId("pageTitle").textContent = "Team Lead Dashboard";
  }
  document.querySelectorAll("[data-admin-only]").forEach((node) => {
    node.hidden = !isAdmin();
  });
  if (isEmployee()) {
    const projectsTab = document.querySelector('[data-section="projects"]');
    projectsTab.setAttribute("aria-label", "View projects");
  }
}

async function initialize() {
  if (!state.token) {
    window.location.replace("../index.html");
    return;
  }
  try {
    state.user = await AuthAPI.get_me(state.token);
    const dashboardByRole = {
      admin: "admin_dashboard.html",
      team_lead: "team_lead_dashboard.html",
      employee: "employee_dashboard.html"
    };
    const expectedRole = document.body.dataset.dashboardRole;
    if (expectedRole && state.user.role !== expectedRole) {
      window.location.replace(`./${dashboardByRole[state.user.role] || "admin_dashboard.html"}`);
      return;
    }
    setUserDetails();
    await loadWorkspace();
    renderWorkspace();
    if (isEmployee()) setSection("tasks");
  } catch (error) {
    if (error?.response?.status === 401) {
      sessionStorage.removeItem("access_token");
      await showSweetAlert({
        title: "Please sign in again",
        text: errorMessage(error),
        icon: "error",
        confirmButtonText: "Return to login"
      });
      window.location.replace("../index.html");
      return;
    }
    await showError(error, "Unable to load your workspace");
  }
}

function addListener(id, eventName, handler) {
  const target = byId(id);
  if (target) target.addEventListener(eventName, handler);
}

document.querySelectorAll(".workspace-nav__item").forEach((button) => {
  button.addEventListener("click", () => setSection(button.dataset.section));
});
document.querySelectorAll(".btn-close[title]").forEach(initializeTooltip);
addListener("projectSearch", "input", renderProjects);
addListener("taskSearch", "input", renderTasks);
["taskProjectFilter", "taskPriorityFilter", "taskStatusFilter"].forEach((id) =>
  addListener(id, "change", renderTasks)
);
addListener("employeeSearch", "input", renderEmployees);
addListener("reportProjectSelect", "change", loadSelectedReport);
addListener("refreshReportButton", "click", loadSelectedReport);
addListener("restoreEmployeeButton", "click", restoreEmployee);
addListener("printReportsButton", "click", () => window.print());
addListener("actionForm", "submit", runFormSubmit);
addListener("addTeamMemberForm", "submit", addProjectMember);
addListener("teamMemberSelect", "change", (event) => {
  byId("addTeamMemberButton").disabled = event.currentTarget.disabled || !event.currentTarget.value;
});
addListener("logoutButton", "click", async () => {
  const confirmed = await confirmAction("Sign out?", "You will need to sign in again to access this workspace.", "Sign out");
  if (!confirmed) return;
  sessionStorage.removeItem("access_token");
  window.location.replace("../index.html");
});

initialize();
