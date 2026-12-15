import {
  loadCurrentUser,
  loadWorkspace,
  state,
  isAdmin,
  isLead,
  isEmployee,
  visibleEmployees
} from "./state/dashboard_state.js";
import {
  byId,
  element,
  initializeTooltip,
  iconButton,
  renderPageActions,
  readable,
  statusBadge,
  emptyState,
  dateLabel,
  newestFirst,
  personName,
  addEmployeeDetail,
  metricCard,
  errorMessage,
  showError,
  showSuccess,
  confirmAction
} from "./components/ui_helpers.js";
import { renderSummary } from "./components/summary_cards.js";
import { renderProjects, openProjectForm } from "./components/project_list.js";
import { renderTasks, renderTaskFilters } from "./components/task_list.js";
import { openTeamModal, addProjectMember } from "./components/team_modal.js";
import { reportProjectOptions, loadSelectedReport } from "./components/report_view.js";
import { openForm, runFormSubmit, isoDate } from "./components/form_modal.js";
import { getTaskDeadlineState } from "./task_deadline.js";
import { showSweetAlert } from "./sweet_alert.js";

let dashboardConfig;
let dashboardContext;
let eventsBound = false;

export async function initializeDashboard(config) {
  dashboardConfig = config;
  const modal = () => bootstrap.Modal.getOrCreateInstance(byId("formModal"));
  dashboardContext = {
    state,
    isAdmin,
    isLead,
    isEmployee,
    visibleEmployees,
    byId,
    element,
    initializeTooltip,
    iconButton,
    readable,
    statusBadge,
    emptyState,
    dateLabel,
    newestFirst,
    personName: (employeeId) => personName(employeeId, state),
    addEmployeeDetail,
    metricCard,
    getTaskDeadlineState,
    showError,
    showSuccess,
    confirmAction,
    isoDate,
    modal
  };
  dashboardContext.openForm = (...args) => openForm(...args, dashboardContext);
  dashboardContext.openProjectForm = (project) => openProjectForm(project, dashboardContext);
  dashboardContext.openTeamModal = (project) => openTeamModal(project, dashboardContext);
  dashboardContext.reloadWorkspace = async () => {
    await loadWorkspace();
    renderWorkspace();
  };
  dashboardContext.renderEmployeeReports = dashboardConfig.renderEmployeeReports;

  bindDashboardEvents();
  if (!state.token) {
    window.location.replace("../index.html");
    return;
  }
  try {
    state.user = await loadCurrentUser();
    const dashboardByRole = {
      admin: "admin_dashboard.html",
      team_lead: "team_lead_dashboard.html",
      employee: "employee_dashboard.html"
    };
    if (state.user.role !== dashboardConfig.role) {
      window.location.replace(`./${dashboardByRole[state.user.role] || "admin_dashboard.html"}`);
      return;
    }

    setUserDetails();
    await loadWorkspace();
    renderWorkspace();
    if (dashboardConfig.initialSection && dashboardConfig.initialSection !== state.activeSection) {
      setSection(dashboardConfig.initialSection);
    }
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

export function setSection(sectionName) {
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
    reports: [
      isEmployee() ? "Your reports" : "Project reports",
      isEmployee()
        ? "Review your task progress and assigned project summaries."
        : "Review delivery progress, completed work and team size."
    ],
    profile: ["My profile", "Your employee account details."]
  };
  if (!descriptions[sectionName]) return;

  byId("pageTitle").textContent = descriptions[sectionName][0];
  byId("pageDescription").textContent = descriptions[sectionName][1];
  renderPageActions(dashboardConfig, sectionName, dashboardContext);
  if (sectionName === "reports") loadSelectedReport(dashboardContext);
}

export function setUserDetails() {
  byId("accountName").textContent = state.user.full_name;
  byId("accountRole").textContent = readable(state.user.role);
  if (dashboardConfig.pageTitle) byId("pageTitle").textContent = dashboardConfig.pageTitle;
  document.querySelectorAll("[data-admin-only]").forEach((node) => {
    node.hidden = !isAdmin();
  });
  if (isEmployee()) {
    const projectsTab = document.querySelector('[data-section="projects"]');
    projectsTab.setAttribute("aria-label", "View projects");
  }
}

export function renderWorkspace() {
  renderSummary(dashboardConfig, dashboardContext);
  renderProjects(dashboardConfig, dashboardContext);
  renderTaskFilters(dashboardContext);
  renderTasks(dashboardConfig, dashboardContext);
  if (isAdmin()) dashboardConfig.renderEmployees(dashboardContext);
  if (isEmployee()) dashboardConfig.renderEmployeeContent?.(dashboardContext);
  else reportProjectOptions(dashboardContext);
  renderPageActions(dashboardConfig, state.activeSection, dashboardContext);
  if (state.activeSection === "reports") loadSelectedReport(dashboardContext);
}

export function bindDashboardEvents() {
  if (eventsBound) return;
  eventsBound = true;

  document.querySelectorAll(".workspace-nav__item").forEach((button) => {
    button.addEventListener("click", () => setSection(button.dataset.section));
  });
  document.querySelectorAll(".btn-close[title]").forEach(initializeTooltip);
  byId("projectSearch")?.addEventListener("input", () => renderProjects(dashboardConfig, dashboardContext));
  byId("taskSearch")?.addEventListener("input", () => renderTasks(dashboardConfig, dashboardContext));
  ["taskProjectFilter", "taskPriorityFilter", "taskStatusFilter"].forEach((id) => {
    byId(id)?.addEventListener("change", () => renderTasks(dashboardConfig, dashboardContext));
  });
  byId("clearTaskFilters")?.addEventListener("click", () => {
    ["taskSearch", "taskProjectFilter", "taskPriorityFilter", "taskStatusFilter"].forEach((id) => {
      const field = byId(id);
      if (field) field.value = "";
    });
    renderTasks(dashboardConfig, dashboardContext);
  });
  byId("employeeSearch")?.addEventListener("input", () => dashboardConfig.renderEmployees(dashboardContext));
  byId("employeeEmailSearch")?.addEventListener("input", () => dashboardConfig.renderEmployees(dashboardContext));
  byId("employeeRoleFilter")?.addEventListener("change", () => dashboardConfig.renderEmployees(dashboardContext));
  byId("clearEmployeeFilters")?.addEventListener("click", () => {
    ["employeeSearch", "employeeEmailSearch", "employeeRoleFilter"].forEach((id) => {
      const field = byId(id);
      if (field) field.value = "";
    });
    dashboardConfig.renderEmployees(dashboardContext);
  });
  byId("reportProjectSelect")?.addEventListener("change", () => loadSelectedReport(dashboardContext));
  byId("refreshReportButton")?.addEventListener("click", () => loadSelectedReport(dashboardContext));
  byId("restoreEmployeeButton")?.addEventListener("click", () => dashboardConfig.restoreEmployee(dashboardContext));
  byId("printReportsButton")?.addEventListener("click", () => window.print());
  byId("actionForm")?.addEventListener("submit", (event) => runFormSubmit(event, dashboardContext));
  byId("addTeamMemberForm")?.addEventListener("submit", (event) => addProjectMember(event, dashboardContext));
  byId("teamMemberSelect")?.addEventListener("change", (event) => {
    byId("addTeamMemberButton").disabled = event.currentTarget.disabled || !event.currentTarget.value;
  });
  byId("logoutButton")?.addEventListener("click", async () => {
    const confirmed = await confirmAction("Sign out?", "You will need to sign in again to access this workspace.", "Sign out");
    if (!confirmed) return;
    sessionStorage.removeItem("access_token");
    window.location.replace("../index.html");
  });
}
