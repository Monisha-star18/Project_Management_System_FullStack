import { getTaskDeadlineState } from "../task_deadline.js";
import {
  byId,
  dateLabel,
  element,
  emptyState,
  iconButton,
  newestFirst,
  personName,
  readable,
  statusBadge
} from "./ui_helpers.js";

export function renderTasks(dashboardConfig, context) {
  const { state } = context;
  const body = byId("taskList");
  const query = byId("taskSearch")?.value.trim().toLowerCase() || "";
  const projectFilter = byId("taskProjectFilter")?.value || "";
  const priorityFilter = byId("taskPriorityFilter")?.value || "";
  const statusFilter = byId("taskStatusFilter")?.value || "";
  const tasks = newestFirst(state.tasks, "created_at", "task_id").filter((task) => {
    const project = state.projects.find((item) => Number(item.project_id) === Number(task.project_id));
    const searchText = `${task.task_title} ${project?.project_name || ""} ${personName(task.employee_id, state)}`.toLowerCase();
    return searchText.includes(query)
      && (!projectFilter || String(task.project_id) === projectFilter)
      && (!priorityFilter || task.priority === priorityFilter)
      && (!statusFilter || task.status === statusFilter);
  });

  if (!tasks.length) {
    const row = element("tr");
    const cell = element("td");
    cell.colSpan = 7;
    const hasFilters = query || projectFilter || priorityFilter || statusFilter;
    const emptyText = dashboardConfig.role === "employee"
      ? "Tasks assigned to you will appear here."
      : "Tasks assigned to your workspace will appear here.";
    cell.append(emptyState("checkbox", hasFilters ? "No matching tasks" : "No tasks yet", hasFilters ? "Adjust or clear your filters." : emptyText));
    row.append(cell);
    body.replaceChildren(row);
    return;
  }

  body.replaceChildren(...tasks.map((task) => {
    const row = element("tr");
    const deadlineState = getTaskDeadlineState(task);
    if (deadlineState) row.classList.add(`task-row--${deadlineState}`);
    const titleCell = element("td");
    titleCell.append(
      element("span", "task-title", task.task_title),
      element("span", "task-subtitle", personName(task.employee_id, state))
    );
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
    const actions = element("div", "row-actions");
    dashboardConfig.taskActions(task, project, context).forEach(({ icon, label, onClick, danger = false, ariaLabel = label }) => {
      actions.append(iconButton(icon, label, onClick, danger, ariaLabel));
    });
    const actionCell = element("td");
    actionCell.append(actions);
    row.append(titleCell, projectCell, priority, status, progress, due, actionCell);
    return row;
  }));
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

export function renderTaskFilters({ state }) {
  const projects = newestFirst(state.projects, "created_at", "project_id");
  populateFilter("taskProjectFilter", [
    { value: "", label: "All projects" },
    ...projects.map((project) => ({ value: String(project.project_id), label: project.project_name }))
  ]);
}
