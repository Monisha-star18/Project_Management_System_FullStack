import BaseAPI from "./base_api.js";

const HealthAPI = {
    check: async () => {
        return await BaseAPI.get("/health/");
    },

    check_database: async () => {
        return await BaseAPI.get("/health/db");
    }
};

export default HealthAPI;
