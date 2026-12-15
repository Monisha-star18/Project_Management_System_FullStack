import ProjectAllotmentAPI from "../../api/project_allotment_api.js";
import TaskAPI from "../../api/task_api.js";
import {
  byId,
  element,
  emptyState,
  iconButton,
  personName,
  readable
} from "./ui_helpers.js";

export function renderTeamMembers(project, members, context) {
  const { state, visibleEmployees, isLead } = context;
  const memberList = byId("teamMemberList");
  byId("teamMemberCount").textContent = `${members.length} ${members.length === 1 ? "member" : "members"} on this project`;

  if (!members.length) {
    memberList.replaceChildren(emptyState("No team members"));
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
        const unfinishedTaskCount = state.tasks.filter((task) =>
          Number(task.project_id) === Number(project.project_id) &&
          Number(task.employee_id) === Number(member.employee_id) &&
          task.status !== "completed"
        ).length;
        const removeButton = iconButton(
          "user-minus",
          "Remove team member",
          () => removeProjectMember(project, member, context),
          true,
          `Remove ${member.employee_name}`
        );
        if (unfinishedTaskCount) {
          const taskLabel = unfinishedTaskCount === 1 ? "task" : "tasks";
          identity.append(element(
            "span",
            "team-member__task-warning",
            `Cannot remove this employee. They have ${unfinishedTaskCount} unfinished ${taskLabel} in this project. Complete or reassign them first.`
          ));
          removeButton.disabled = true;
        }
        row.append(removeButton);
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
    ? "Members can be removed only when all their project tasks are completed. Completed tasks are deleted on removal."
    : "Only the assigned project lead can change team membership.";
}

async function refreshTeamMembers(project, context) {
  const [result, tasks] = await Promise.all([
    ProjectAllotmentAPI.get_project_employees(project.project_id),
    TaskAPI.get_project_tasks(project.project_id)
  ]);
  context.state.tasks = [
    ...context.state.tasks.filter((task) => Number(task.project_id) !== Number(project.project_id)),
    ...tasks
  ];
  renderTeamMembers(project, result.members || [], context);
}

export async function openTeamModal(project, context) {
  const { state, isLead, showError } = context;
  state.currentTeamProject = project;
  byId("teamModalTitle").textContent = project.project_name;
  byId("teamMemberCount").textContent = "Loading project members…";
  byId("teamMemberList").replaceChildren(emptyState("Loading team"));
  byId("addTeamMemberForm").hidden = !isLead() || Number(project.lead_id) !== Number(state.user.employee_id);
  byId("teamMemberSelect").disabled = true;
  byId("addTeamMemberButton").disabled = true;
  bootstrap.Modal.getOrCreateInstance(byId("teamModal")).show();
  try {
    await refreshTeamMembers(project, context);
  } catch (error) {
    byId("teamMemberList").replaceChildren(emptyState("Unable to load team"));
    await showError(error, "Unable to load project members");
  }
}

export async function addProjectMember(event, context) {
  event.preventDefault();
  const { state, confirmAction, reloadWorkspace, showError, showSuccess } = context;
  const project = state.currentTeamProject;
  const employeeId = Number(byId("teamMemberSelect").value);
  if (!project) {
    await showError(new Error("Select a project before adding a team member."));
    return;
  }
  if (!employeeId) {
    await showError(new Error("Select an employee to add to this project team."), "Choose an employee");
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
    await ProjectAllotmentAPI.add_employee(project.project_id, { employee_id: employeeId });
    await reloadWorkspace();
    await refreshTeamMembers(project, context);
    await showSuccess("Member added", `${personName(employeeId, state)} has been added to ${project.project_name}.`);
  } catch (error) {
    await showError(error, "Unable to add project member");
  } finally {
    button.disabled = byId("teamMemberSelect").disabled || !byId("teamMemberSelect").value;
  }
}

export async function removeProjectMember(project, member, context) {
  const { confirmAction, reloadWorkspace, showError, showSuccess } = context;
  const confirmed = await confirmAction(
    "Remove this project member?",
    `${member.employee_name} and their tasks will be removed from "${project.project_name}".`,
    "Remove member"
  );
  if (!confirmed) return;

  try {
    await ProjectAllotmentAPI.remove_employee(project.project_id, member.employee_id);
    await reloadWorkspace();
    await refreshTeamMembers(project, context);
    await showSuccess("Member removed", `${member.employee_name} and their project tasks have been removed.`);
  } catch (error) {
    await showError(error, "Unable to remove project member");
  }
}
