import { initializeDashboard } from "../utils/dashboard_utilities.js";
import ProjectAPI from "../api/project_api.js";
import EmployeeAPI from "../api/employee_api.js";
import { showSweetAlert } from "../utils/sweet_alert.js";

function employeeAssignments(employee, state) {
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

function renderEmployees(context) {
  const { byId, element, state, visibleEmployees, readable, emptyState, iconButton } = context;
  const body = byId("employeeList");
  const query = byId("employeeSearch").value.trim().toLowerCase();
  const employees = visibleEmployees().filter((employee) =>
    `${employee.full_name} ${employee.email} ${employee.department} ${employee.employee_id}`.toLowerCase().includes(query)
  );
  if (!employees.length) {
    const row = element("tr");
    const cell = element("td");
    cell.colSpan = 6;
    cell.append(emptyState("users", query ? "No matching people" : "No employees found", "Try changing the search."));
    row.append(cell);
    body.replaceChildren(row);
    return;
  }

  body.replaceChildren(...employees.map((employee) => {
    const row = element("tr");
    const nameCell = element("td");
    nameCell.append(element("span", "person-name", employee.full_name), element("span", "person-email", employee.email));
    const assignmentCell = createEmployeeAssignmentCell(employee, context);
    const actionCell = element("td");
    const actions = element("div", "row-actions");
    const viewButton = element("button", "btn btn-outline-brand btn-sm", "View more");
    viewButton.type = "button";
    viewButton.addEventListener("click", () => showEmployeeDetails(employee, context));
    actions.append(
      viewButton,
      iconButton("edit", "Edit employee details", () => openEmployeeForm(employee, context), false, `Edit ${employee.full_name}`),
      iconButton("trash", "Delete employee", () => deleteEmployee(employee, context), true, `Delete ${employee.full_name}`)
    );
    actionCell.append(actions);
    row.append(
      nameCell,
      element("td", "", `#${employee.employee_id}`),
      element("td", "", employee.department),
      element("td", "", readable(employee.role)),
      assignmentCell,
      actionCell
    );
    return row;
  }));
}

function createEmployeeAssignmentCell(employee, { element, state }) {
  const cell = element("td");
  const assignments = employeeAssignments(employee, state);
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

function showEmployeeDetails(employee, context) {
  const { byId, element, state, readable, dateLabel, addEmployeeDetail } = context;
  const details = element("div", "employee-details");
  addEmployeeDetail(details, "Employee ID", `#${employee.employee_id}`);
  addEmployeeDetail(details, "Full name", employee.full_name);
  addEmployeeDetail(details, "Email", employee.email);
  addEmployeeDetail(details, "Phone", employee.phone);
  addEmployeeDetail(details, "Department", employee.department);
  addEmployeeDetail(details, "Role", readable(employee.role));
  addEmployeeDetail(details, "Joining date", employee.joining_date ? dateLabel(employee.joining_date) : "");

  const assignments = employeeAssignments(employee, state);
  const projects = element("section", "employee-details__section");
  projects.append(element("h3", "", "Projects and teams"));
  if (assignments.projects.length) {
    const list = element("ul", "employee-details__list");
    assignments.projects.forEach((project) => list.append(element("li", "", project.project_name)));
    projects.append(list);
  } else {
    projects.append(element("p", "employee-details__empty", "Not assigned to a project team."));
  }

  const tasks = element("section", "employee-details__section");
  tasks.append(element("h3", "", `Tasks (${assignments.tasks.length})`));
  if (assignments.tasks.length) {
    const list = element("ul", "employee-details__list");
    assignments.tasks.forEach((task) => {
      const project = state.projects.find((item) => Number(item.project_id) === Number(task.project_id));
      list.append(element("li", "", `${task.task_title} · ${project?.project_name || "Project"} · ${readable(task.status)}`));
    });
    tasks.append(list);
  } else {
    tasks.append(element("p", "employee-details__empty", "No tasks assigned."));
  }
  byId("employeeDetailsBody").replaceChildren(details, projects, tasks);
  bootstrap.Modal.getOrCreateInstance(byId("employeeDetailsModal")).show();
}

function openEmployeeForm(employee, context) {
  const { state, openForm, isoDate, reloadWorkspace, showSuccess } = context;
  const updating = Boolean(employee);
  const latestJoiningDate = new Date();
  latestJoiningDate.setHours(0, 0, 0, 0);
  latestJoiningDate.setDate(latestJoiningDate.getDate() - 1);
  const departments = [
    { value: "Unassigned", label: "Unassigned" },
    { value: "IT", label: "IT" },
    { value: "Finance", label: "Finance" }
  ];
  const fields = updating ? [
    { name: "full_name", label: "Full name", required: true, minLength: 3, maxLength: 50, value: employee.full_name },
    { name: "email", label: "Email address", type: "email", required: true, value: employee.email },
    { name: "phone", label: "Phone number", type: "tel", placeholder: "10-digit number", value: employee.phone || "" },
    { name: "department", label: "Department", type: "select", required: true, value: employee.department, options: departments }
  ] : [
    { name: "full_name", label: "Full name", required: true, minLength: 3, maxLength: 50 },
    { name: "email", label: "Email address", type: "email", required: true },
    { name: "phone", label: "Phone number", type: "tel", placeholder: "10-digit number" },
    { name: "department", label: "Department", type: "select", required: true, options: departments },
    { name: "role", label: "Role", type: "select", required: true, options: [
      { value: "employee", label: "Employee" }, { value: "team_lead", label: "Team lead" }
    ] },
    { name: "joining_date", label: "Joining date", type: "date", required: true, max: isoDate(latestJoiningDate), help: "Choose a date before today." },
    { name: "password", label: "Temporary password", type: "password", required: true, minLength: 8, maxLength: 16, help: "Use 8–16 letters, numbers or @$!%*?&." }
  ];

  openForm(updating ? "Update employee" : "Add employee", "PEOPLE", fields, updating ? "Save changes" : "Create employee", async (values) => {
    const data = { ...values };
    if (values.phone.trim()) data.phone = values.phone.trim();
    else if (updating) delete data.phone;
    else data.phone = null;
    if (updating) await EmployeeAPI.update(employee.employee_id, data, state.token);
    else await EmployeeAPI.create(data, state.token);
    await reloadWorkspace();
    await showSuccess(updating ? "Employee updated" : "Employee created", `${values.full_name} has been ${updating ? "updated" : "added"} successfully.`);
  });
}

async function deleteEmployee(employee, { state, confirmAction, reloadWorkspace, showError, showSuccess }) {
  const confirmed = await confirmAction("Delete this employee?", `${employee.full_name} will lose access. You can restore the account later.`, "Delete employee");
  if (!confirmed) return;
  try {
    await EmployeeAPI.delete(employee.employee_id, state.token);
    await reloadWorkspace();
    await showSuccess("Employee deleted", `${employee.full_name}'s account has been deactivated.`);
  } catch (error) {
    await showError(error);
  }
}

async function restoreEmployee({ state, confirmAction, reloadWorkspace, showError, showSuccess }) {
  const restorable = state.inactiveEmployees.filter((employee) => employee.role !== "admin");
  if (!restorable.length) {
    await showSweetAlert({
      title: "No employees to restore",
      text: "Deleted employee accounts will appear here.",
      icon: "info",
      confirmButtonText: "Close"
    });
    return;
  }
  const inputOptions = Object.fromEntries(restorable.map((employee) => [
    employee.employee_id,
    `${employee.full_name} · #${employee.employee_id}`
  ]));
  const result = await showSweetAlert({
    title: "Restore employee",
    text: "Choose a deactivated account to restore.",
    input: "select",
    inputOptions,
    inputPlaceholder: "Select an employee",
    showCancelButton: true,
    confirmButtonText: "Continue",
    cancelButtonText: "Cancel",
    inputValidator: (value) => !value ? "Select an employee to continue." : undefined
  });
  if (!result.isConfirmed) return;

  const employeeId = Number(result.value);
  const employee = restorable.find((item) => Number(item.employee_id) === employeeId);
  if (!await confirmAction("Restore this employee?", `${employee?.full_name || `Employee #${employeeId}`} will be able to sign in again.`, "Restore employee")) return;
  try {
    await EmployeeAPI.restore(employeeId, state.token);
    await reloadWorkspace();
    await showSuccess("Employee restored", `Employee #${employeeId} is active again.`);
  } catch (error) {
    await showError(error);
  }
}

function openLeadChangeForm(project, context) {
  const { state, openForm, reloadWorkspace, showSuccess } = context;
  const leads = state.employees.filter((employee) => employee.role === "team_lead");
  const options = [
    { value: "", label: "Choose a team lead" },
    ...leads
      .filter((employee) => Number(employee.employee_id) !== Number(project.lead_id))
      .map((employee) => ({
        value: employee.employee_id,
        label: `${employee.full_name} · #${employee.employee_id}`
      }))
  ];
  openForm("Change project lead", project.project_name, [
    { name: "lead_id", label: "New team lead", type: "select", required: true, options },
    { name: "remark_on_remove", label: "Reason for changing the lead", type: "textarea", required: true, minLength: 10, maxLength: 100, help: "10–100 characters. This is recorded for the outgoing lead." }
  ], "Change lead", async (values) => {
    await ProjectAPI.change_lead(project.project_id, {
      lead_id: Number(values.lead_id),
      remark_on_remove: values.remark_on_remove.trim()
    }, state.token);
    await reloadWorkspace();
    await showSuccess("Project lead changed", `${state.employees.find((employee) => Number(employee.employee_id) === Number(values.lead_id))?.full_name || `Employee #${values.lead_id}`} is now leading ${project.project_name}.`);
  });
}

async function deleteProject(project, { state, confirmAction, reloadWorkspace, showError, showSuccess }) {
  const confirmed = await confirmAction("Delete this project?", `"${project.project_name}" and its associated records may be permanently removed.`, "Delete project");
  if (!confirmed) return;
  try {
    await ProjectAPI.delete(project.project_id, state.token);
    await reloadWorkspace();
    await showSuccess("Project deleted", `${project.project_name} has been removed.`);
  } catch (error) {
    await showError(error);
  }
}

function summaryMetrics({ state, visibleEmployees }) {
  const completed = state.tasks.filter((task) => task.status === "completed").length;
  return [
    ["folder", "Projects", state.projects.length],
    ["list-check", "Total tasks", state.tasks.length],
    ["progress-check", "Completed", completed],
    ["users", "Active people", visibleEmployees().length]
  ];
}

function pageActions(section, context) {
  if (section === "projects") {
    return [{ label: "New project", icon: "plus", onClick: () => context.openProjectForm() }];
  }
  if (section === "employees") {
    return [{ label: "Add employee", icon: "user-plus", onClick: () => openEmployeeForm(null, context) }];
  }
  return [];
}

function projectActions(project, context) {
  const { openProjectForm, openTeamModal } = context;
  return [
    {
      icon: "edit",
      label: "Edit project",
      ariaLabel: `Edit ${project.project_name}`,
      onClick: () => openProjectForm(project)
    },
    {
      icon: "users",
      label: "View team members",
      ariaLabel: `View team members for ${project.project_name}`,
      onClick: () => openTeamModal(project)
    },
    {
      icon: "user-cog",
      label: "Change project lead",
      ariaLabel: `Change lead for ${project.project_name}`,
      onClick: () => openLeadChangeForm(project, context)
    },
    {
      icon: "trash",
      label: "Delete project",
      ariaLabel: `Delete ${project.project_name}`,
      danger: true,
      onClick: () => deleteProject(project, context)
    }
  ];
}

const dashboardConfig = {
  role: "admin",
  initialSection: "projects",
  summaryMetrics,
  pageActions,
  projectActions,
  taskActions: () => [],
  renderEmployees,
  restoreEmployee
};

initializeDashboard(dashboardConfig);
