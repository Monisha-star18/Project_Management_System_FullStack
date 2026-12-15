import ProjectAPI from "../../api/project_api.js";
import {
  byId,
  dateLabel,
  element,
  emptyState,
  iconButton,
  newestFirst,
  personName,
  statusBadge
} from "./ui_helpers.js";

export function renderProjects(dashboardConfig, context) {
  const { state, openProjectForm, openTeamModal } = context;
  const container = byId("projectList");
  const query = byId("projectSearch").value.trim().toLowerCase();
  const projects = newestFirst(state.projects, "created_at", "project_id")
    .filter((project) => `${project.project_name} ${project.project_description || ""}`.toLowerCase().includes(query));

  if (!projects.length) {
    const assigned = dashboardConfig.role === "team_lead" || dashboardConfig.role === "employee";
    container.replaceChildren(emptyState(
      "folders",
      query ? "No matching projects" : assigned ? "No projects assigned yet" : "No projects yet",
      query ? "Try a different search." : assigned ? "Projects assigned to you will appear here." : "Projects you can access will appear here."
    ));
    return;
  }

  const cards = projects.map((project) => {
    const card = element("article", "project-card");
    const top = element("div", "project-card__top");
    top.append(element("h3", "project-card__title", project.project_name), statusBadge(project.status));
    const description = element("p", "project-card__description", project.project_description || "No project description provided.");
    const dates = element("div", "project-card__dates", `${dateLabel(project.start_date)} – ${dateLabel(project.expected_end_date)}`);
    const footer = element("div", "project-card__footer");
    const lead = dashboardConfig.role === "employee"
      ? "Assigned to you"
      : `Lead: ${personName(project.lead_id, state)}`;
    footer.append(element("span", "project-card__lead", lead));

    const actions = element("div", "project-card__actions");
    const actionDefinitions = dashboardConfig.projectActions(project, context);
    actionDefinitions.forEach(({ icon, label, onClick, danger = false, ariaLabel = label }) => {
      actions.append(iconButton(icon, label, onClick, danger, ariaLabel));
    });
    footer.append(actions);
    card.append(top, description, dates, footer);
    return card;
  });
  container.replaceChildren(...cards);
}

function projectLeadOptions(employees, selectedId) {
  const leads = employees.filter((employee) => employee.role === "team_lead");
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

export function openProjectForm(project, context) {
  const { state, openForm, isoDate, reloadWorkspace, showSuccess } = context;
  const updating = Boolean(project);
  const fields = [
    { name: "project_name", label: "Project name", required: true, minLength: 3, maxLength: 100, value: project?.project_name || "" },
    { name: "project_description", label: "Description", type: "textarea", maxLength: 500, value: project?.project_description || "" },
    ...(updating ? [] : [{
      name: "lead_id",
      label: "Team lead",
      type: "select",
      required: true,
      options: projectLeadOptions(state.employees)
    }]),
    { name: "start_date", label: "Start date", type: "date", required: true, value: project?.start_date || isoDate(new Date()) },
    { name: "expected_end_date", label: "Expected end date", type: "date", required: true, value: project?.expected_end_date || isoDate(new Date(Date.now() + 14 * 86400000)) },
    ...(updating ? [{
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      value: project.status,
      options: [
        { value: "planning", label: "Planning" }, { value: "started", label: "Started" },
        { value: "pending", label: "Pending" }, { value: "completed", label: "Completed" },
        { value: "dropped", label: "Dropped" }
      ]
    }] : [])
  ];

  openForm(updating ? "Update project" : "Create project", "PROJECTS", fields, updating ? "Save changes" : "Create project", async (values) => {
    const startDate = Date.parse(`${values.start_date}T00:00:00Z`);
    const endDate = Date.parse(`${values.expected_end_date}T00:00:00Z`);
    if (endDate < startDate) throw new Error("The expected end date must be on or after the start date.");
    if (endDate - startDate < 7 * 86400000) throw new Error("Project duration must be at least 7 days.");

    const data = { ...values, project_description: values.project_description.trim() || null };
    if (updating) {
      delete data.lead_id;
      await ProjectAPI.update(project.project_id, data, state.token);
    } else {
      data.lead_id = Number(data.lead_id);
      await ProjectAPI.create(data, state.token);
    }
    await reloadWorkspace();
    await showSuccess(updating ? "Project updated" : "Project created", `${values.project_name} is ready to go.`);
  });
}
