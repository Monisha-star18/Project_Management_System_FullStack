import BaseAPI from "./base_api.js";

const TaskAPI = {
    create: async (project_id, data) => {
        return await BaseAPI.post(`/projects/${project_id}/tasks`, data);
    },

    get_project_tasks: async (project_id) => {
        return await BaseAPI.get(`/projects/${project_id}/tasks`);
    },

    get_by_id: async (task_id) => {
        return await BaseAPI.get(`/tasks/${task_id}`);
    },

    get_my_tasks: async () => {
        return await BaseAPI.get("/employees/me/tasks");
    },

    get_employee_project_tasks: async (project_id, employee_id) => {
        return await BaseAPI.get(
            `/projects/${project_id}/employees/${employee_id}/tasks`
        );
    },

    update: async (task_id, data) => {
        return await BaseAPI.patch(`/tasks/${task_id}`, data);
    },

    update_progress: async (task_id, data) => {
        return await BaseAPI.patch(`/tasks/${task_id}/progress`, data);
    },

    delete: async (task_id) => {
        return await BaseAPI.delete(`/tasks/${task_id}`);
    }
};

export default TaskAPI;
