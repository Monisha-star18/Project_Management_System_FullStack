import BaseAPI from "./base_api.js";
import { authConfig } from "./auth_config.js";

const ProjectAllotmentAPI = {
    add_employee: async (project_id, data, token) => {
        return await BaseAPI.post(
            `/projects/${project_id}/allotments`,
            data,
            authConfig(token)
        );
    },

    get_project_employees: async (project_id, token) => {
        return await BaseAPI.get(
            `/projects/${project_id}/allotments`,
            authConfig(token)
        );
    },

    get_employee_allotments: async (employee_id, token) => {
        return await BaseAPI.get(
            `/projects/employees/${employee_id}/allotments`,
            authConfig(token)
        );
    },

    remove_employee: async (project_id, employee_id, token) => {
        return await BaseAPI.delete(
            `/projects/${project_id}/allotments/${employee_id}`,
            authConfig(token)
        );
    }
};

export default ProjectAllotmentAPI;
