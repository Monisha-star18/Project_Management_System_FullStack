import BaseAPI from "./base_api.js";

const ProjectAllotmentAPI = {
    add_employee: async (project_id, data) => {
        return await BaseAPI.post(`/projects/${project_id}/allotments`, data);
    },

    get_project_employees: async (project_id) => {
        return await BaseAPI.get(`/projects/${project_id}/allotments`);
    },

    get_employee_allotments: async (employee_id) => {
        return await BaseAPI.get(`/projects/employees/${employee_id}/allotments`);
    },

    remove_employee: async (project_id, employee_id) => {
        return await BaseAPI.delete(`/projects/${project_id}/allotments/${employee_id}`);
    }
};

export default ProjectAllotmentAPI;
