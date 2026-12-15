import AuthAPI from "../../api/auth_api.js";
import EmployeeAPI from "../../api/employee_api.js";
import ProjectAPI from "../../api/project_api.js";
import ProjectAllotmentAPI from "../../api/project_allotment_api.js";
import TaskAPI from "../../api/task_api.js";
import { newestFirst } from "../components/ui_helpers.js";

export const TASK_REQUEST_BATCH_SIZE = 5;

export const state = {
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

export const isAdmin = () => state.user?.role === "admin";
export const isLead = () => state.user?.role === "team_lead";
export const isEmployee = () => state.user?.role === "employee";
export const visibleEmployees = () => state.employees.filter((employee) => employee.role !== "admin");

export async function fetchAllProjects() {
  const projects = [];
  for (let page = 1; page <= 100; page += 1) {
    const batch = await ProjectAPI.get_all(state.token, page, 100);
    projects.push(...batch);
    if (batch.length < 100) break;
  }
  return newestFirst(projects, "created_at", "project_id");
}

export async function fetchAllEmployees() {
  const firstPage = await EmployeeAPI.get_all(state.token, 1, 100);
  const employees = [...(firstPage.employees || [])];
  for (let page = 2; page <= (firstPage.pages || 1); page += 1) {
    const result = await EmployeeAPI.get_all(state.token, page, 100);
    employees.push(...(result.employees || []));
  }
  return employees.sort((a, b) => Number(b.employee_id) - Number(a.employee_id));
}

export async function fetchAllInactiveEmployees() {
  const firstPage = await EmployeeAPI.get_inactive(state.token, 1, 100);
  const employees = [...(firstPage.employees || [])];
  for (let page = 2; page <= (firstPage.pages || 1); page += 1) {
    const result = await EmployeeAPI.get_inactive(state.token, page, 100);
    employees.push(...(result.employees || []));
  }
  return employees.sort((a, b) => Number(b.employee_id) - Number(a.employee_id));
}

export async function fetchTasks() {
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

export async function fetchAllProjectMembers() {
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

export async function loadWorkspace() {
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

export async function loadCurrentUser() {
  return AuthAPI.get_me(state.token);
}
