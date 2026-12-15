import { showSweetAlert } from "../sweet_alert.js";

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

export const byId = (id) => document.getElementById(id);

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function initializeTooltip(target) {
  if (!window.bootstrap?.Tooltip) return;
  window.bootstrap.Tooltip.getOrCreateInstance(target, {
    container: "body",
    placement: "top",
    trigger: "hover focus"
  });
}

export function iconButton(iconName, label, onClick, danger = false, ariaLabel = label) {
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

export function actionButton(label, action, iconName = null) {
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

export function renderPageActions(dashboardConfig, activeSection, context) {
  const actions = dashboardConfig.pageActions(activeSection, context);
  byId("pageActions").replaceChildren(
    ...actions.map(({ label, onClick, icon }) => actionButton(label, onClick, icon))
  );
}

export function readable(value) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function statusBadge(status) {
  return element("span", `status-pill status-pill--${status}`, readable(status));
}

export function emptyState(iconName, heading, detail) {
  const stateNode = element("div", "empty-state");
  const icon = element("i", `ti ti-${iconName}`);
  icon.setAttribute("aria-hidden", "true");
  stateNode.append(icon, element("strong", "", heading), element("span", "", detail));
  return stateNode;
}

export function dateLabel(dateValue) {
  if (!dateValue) return "No date";
  const date = new Date(`${dateValue}T00:00:00`);
  return Number.isNaN(date.getTime()) ? String(dateValue) : date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

export function newestFirst(items, dateField, idField) {
  return [...items].sort((a, b) => {
    const dateDifference = new Date(b[dateField] || 0) - new Date(a[dateField] || 0);
    if (Number.isFinite(dateDifference) && dateDifference !== 0) return dateDifference;
    return Number(b[idField] || 0) - Number(a[idField] || 0);
  });
}

export function personName(employeeId, state) {
  if (Number(employeeId) === Number(state.user?.employee_id)) return state.user.full_name;
  const employee = state.employees.find((person) => Number(person.employee_id) === Number(employeeId));
  return employee?.full_name || `Employee #${employeeId}`;
}

export function addEmployeeDetail(container, label, value) {
  const item = element("div", "employee-detail");
  item.append(element("span", "employee-detail__label", label));
  item.append(element("span", "employee-detail__value", value || "Not provided"));
  container.append(item);
}

export function metricCard(label, value) {
  const card = element("article", "report-metric");
  card.append(element("div", "report-metric__label", label));
  card.append(element("div", "report-metric__value", String(value)));
  return card;
}

export function errorMessage(error) {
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

export async function showError(error, title = "Unable to complete action") {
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

export async function showSuccess(title, text) {
  await showSweetAlert({
    title,
    text,
    icon: "success",
    confirmButtonText: "Done"
  });
}

export async function confirmAction(title, text, confirmButtonText = "Continue") {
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
