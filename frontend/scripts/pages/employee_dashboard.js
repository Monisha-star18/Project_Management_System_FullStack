import { initializeDashboard } from "../utils/dashboard_utilities.js";
import { getTaskDeadlineState } from "../utils/task_deadline.js";
import TaskAPI from "../api/task_api.js";

//allowing an employee to update a task's progress
function openProgressForm(
  task, 
  { openForm, reloadWorkspace, showSuccess }
) 
{
  // /Opening the progress form
  const currentProgress = Number(task.progress_percentage);
  const minimumProgress = Math.max(5, currentProgress + 1);
  const minimumMessage = currentProgress < 5
    ? `Progress must be at least 5% and greater than the current ${currentProgress}%.`
    : `Progress must be greater than the current ${currentProgress}%.`;
  openForm(
    "Update task progress", 
    task.task_title, 
    [
      {
        name: "progress_percentage",
        label: "Progress (%)",
        type: "number",
        min: minimumProgress,
        max: 100,
        minMessage: minimumMessage,
        maxMessage: "Progress can't be more than 100%.",
        required: true,
        value: task.progress_percentage
      },
      { name: "status", label: "Status", type: "select", required: true, value: task.status, options: [
        { value: "todo", label: "To do" }, { value: "in_progress", label: "In progress" },
        { value: "on_hold", label: "On hold" }, { value: "completed", label: "Completed" }]
      },
      { name: "remarks", label: "Remarks", type: "textarea", value: task.remarks || "" }
    ], 
    "Update progress", 
    async (values) => {
      const progress = Number(values.progress_percentage);

      if (progress < 5) throw new Error("Progress must be at least 5%.");
      if (progress <= currentProgress) {
        throw new Error(`Progress must be greater than the current ${currentProgress}%.`);
      }
      if (progress > 100) throw new Error("Progress can't be more than 100%.");
      
      if (values.status === "completed" && progress !== 100) 
        throw new Error("Completed tasks must have 100% progress.");
      
      if (values.status !== "completed" && progress === 100) 
        throw new Error("100% progress requires completed status.");
      
      await TaskAPI.update_progress(task.task_id, {
        progress_percentage: progress,
        status: values.status,
        remarks: values.remarks.trim() || null
      });

      await reloadWorkspace();
      await showSuccess("Progress updated", `${task.task_title} is now ${progress}% complete.`);
    }
  );
}

//displaying the logged-in employee's profile details
function renderEmployeeProfile({ byId, state, element, addEmployeeDetail, readable, dateLabel }) 
{
  //Find the profile container
  const profile = byId("employeeProfileDetails");

  if (!profile || !state.user) return;

  //Create a container for employee details
  const details = element("div", "employee-details");
  addEmployeeDetail(details, "Employee ID", `#${state.user.employee_id}`);
  addEmployeeDetail(details, "Full name", state.user.full_name);
  addEmployeeDetail(details, "Email", state.user.email);
  addEmployeeDetail(details, "Phone", state.user.phone);
  addEmployeeDetail(details, "Department", state.user.department);
  addEmployeeDetail(details, "Role", readable(state.user.role));
  addEmployeeDetail(details, "Joining date", state.user.joining_date ? dateLabel(state.user.joining_date) : "");
  
  //Display the employee details
  profile.replaceChildren(details);
}

function renderEmployeeReports(context) 
{
  const { byId, state, metricCard, getTaskDeadlineState } = context;
  
  const personal = byId("personalReportMetrics");
  
  if (!personal) return;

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
}

function renderEmployeeContent(context) {
  renderEmployeeProfile(context);
  renderEmployeeReports(context);
}

//Calculate dashboard metrics
function summaryMetrics({ state }) 
{
  const completed = state.tasks.filter((task) => task.status === "completed").length;
  const overdue = state.tasks.filter((task) => getTaskDeadlineState(task) === "overdue").length;
  return [
    ["folder", "Projects", state.projects.length],
    ["list-check", "Total tasks", state.tasks.length],
    ["progress-check", "Completed", completed],
    ["alert-triangle", "Overdue", overdue]
  ];
}

//Controls whether an employee can update a task's progress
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

//Configure Employee Dashboard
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
