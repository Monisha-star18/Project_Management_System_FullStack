import BaseAPI from "./base_api.js";

const EmployeeAPI = {
    
    create: async (data) => {
        return await BaseAPI.post("/employees/registration", data);
    },

    get_all: async (page = 1, size = 10) => {
        return await BaseAPI.get(
            "/employees/",
            { params: { page, size } }
        );
    },

    get_inactive: async (page = 1, size = 10) => {
        return await BaseAPI.get(
            "/employees/inactive",
            { params: { page, size } }
        );
    },

    get_by_id: async (employee_id) => {
        return await BaseAPI.get(`/employees/${employee_id}`);
    },

    update: async (employee_id, data) => {
        return await BaseAPI.patch(`/employees/${employee_id}`, data);
    },

    delete: async (employee_id) => {
        return await BaseAPI.delete(`/employees/${employee_id}`);
    },

    restore: async (employee_id) => {
        return await BaseAPI.patch(`/employees/${employee_id}/restore`, {});
    }
};

export default EmployeeAPI;
