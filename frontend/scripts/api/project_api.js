import BaseAPI from "./base_api.js";
import { authConfig } from "./auth_config.js";

const ProjectAPI = {
    create: async (data, token) => {
        return await BaseAPI.post("/projects/", data, authConfig(token));
    },

    get_all: async (token, page = 1, size = 10) => {
        return await BaseAPI.get(
            "/projects/",
            authConfig(token, { params: { page, size } })
        );
    },

    get_by_id: async (project_id, token) => {
        return await BaseAPI.get(
            `/projects/${project_id}`,
            authConfig(token)
        );
    },

    update: async (project_id, data, token) => {
        return await BaseAPI.patch(
            `/projects/${project_id}`,
            data,
            authConfig(token)
        );
    },

    change_lead: async (project_id, data, token) => {
        return await BaseAPI.patch(
            `/projects/${project_id}/lead`,
            data,
            authConfig(token)
        );
    },

    delete: async (project_id, token) => {
        return await BaseAPI.delete(
            `/projects/${project_id}`,
            authConfig(token)
        );
    }
};

export default ProjectAPI;
