import BaseAPI from "./base_api.js";
import { authConfig } from "./auth_config.js";

const TaskAPI = {
    create: async (project_id, data, token) => {
        return await BaseAPI.post(
            `/projects/${project_id}/tasks`,
            data,
            authConfig(token)
        );
    },

    get_project_tasks: async (project_id, token) => {
        return await BaseAPI.get(
            `/projects/${project_id}/tasks`,
            authConfig(token)
        );
    },

    get_by_id: async (task_id, token) => {
        return await BaseAPI.get(`/tasks/${task_id}`, authConfig(token));
    },

    get_my_tasks: async (token) => {
        return await BaseAPI.get("/employees/me/tasks", authConfig(token));
    },

    get_employee_project_tasks: async (project_id, employee_id, token) => {
        return await BaseAPI.get(
            `/projects/${project_id}/employees/${employee_id}/tasks`,
            authConfig(token)
        );
    },

    update: async (task_id, data, token) => {
        return await BaseAPI.patch(
            `/tasks/${task_id}`,
            data,
            authConfig(token)
        );
    },

    update_progress: async (task_id, data, token) => {
        return await BaseAPI.patch(
            `/tasks/${task_id}/progress`,
            data,
            authConfig(token)
        );
    },

    delete: async (task_id, token) => {
        return await BaseAPI.delete(`/tasks/${task_id}`, authConfig(token));
    }
};

export default TaskAPI;
