import BaseAPI from "./base_api.js";
import { authConfig } from "./auth_config.js";

const ReportAPI = {
    get_project_report: async (project_id, token) => {
        return await BaseAPI.get(
            `/reports/projects/${project_id}`,
            authConfig(token)
        );
    }
};

export default ReportAPI;
