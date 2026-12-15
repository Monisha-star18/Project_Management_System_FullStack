import BaseAPI from "./base_api.js";

const ProjectAPI = {
    create: async (data) => {
        return await BaseAPI.post("/projects/", data);
    },

    get_all: async (page = 1, size = 10) => {
        return await BaseAPI.get(
            "/projects/",
            { params: { page, size } }
        );
    },

    get_by_id: async (project_id) => {
        return await BaseAPI.get(`/projects/${project_id}`);
    },

    update: async (project_id, data) => {
        return await BaseAPI.patch(`/projects/${project_id}`, data);
    },

    change_lead: async (project_id, data) => {
        return await BaseAPI.patch(`/projects/${project_id}/lead`, data);
    },

    delete: async (project_id) => {
        return await BaseAPI.delete(`/projects/${project_id}`);
    }
};

export default ProjectAPI;
