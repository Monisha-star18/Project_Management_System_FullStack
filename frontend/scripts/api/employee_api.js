import BaseAPI from "./base_api.js";
import { authConfig } from "./auth_config.js";

const EmployeeAPI = {
    create: async (data, token) => {
        return await BaseAPI.post(
            "/employees/registration",
            data,
            authConfig(token)
        );
    },

    get_all: async (token, page = 1, size = 10) => {
        return await BaseAPI.get(
            "/employees/",
            authConfig(token, { params: { page, size } })
        );
    },

    get_inactive: async (token, page = 1, size = 10) => {
        return await BaseAPI.get(
            "/employees/inactive",
            authConfig(token, { params: { page, size } })
        );
    },

    get_by_id: async (employee_id, token) => {
        return await BaseAPI.get(
            `/employees/${employee_id}`,
            authConfig(token)
        );
    },

    update: async (employee_id, data, token) => {
        return await BaseAPI.patch(
            `/employees/${employee_id}`,
            data,
            authConfig(token)
        );
    },

    delete: async (employee_id, token) => {
        return await BaseAPI.delete(
            `/employees/${employee_id}`,
            authConfig(token)
        );
    },

    restore: async (employee_id, token) => {
        return await BaseAPI.patch(
            `/employees/${employee_id}/restore`,
            {},
            authConfig(token)
        );
    }
};

export default EmployeeAPI;
