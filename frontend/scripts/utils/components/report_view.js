import ReportAPI from "../../api/report_api.js";
import {
  byId,
  dateLabel,
  element,
  emptyState,
  metricCard,
  newestFirst,
  showError,
  statusBadge
} from "./ui_helpers.js";

export function reportProjectOptions({ state }) {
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

export function renderReport(report) {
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

export async function loadSelectedReport(context) {
  const { state, isEmployee, renderEmployeeReports } = context;
  if (isEmployee()) {
    renderEmployeeReports(context);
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
      const icon = element("i", "ti ti-refresh");
      icon.setAttribute("aria-hidden", "true");
      button.replaceChildren(icon, document.createTextNode(" Refresh report"));
    }
  }
}
