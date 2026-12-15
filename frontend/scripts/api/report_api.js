import BaseAPI from "./base_api.js";

const ReportAPI = {
    get_project_report: async (project_id) => {
        return await BaseAPI.get(`/reports/projects/${project_id}`);
    }
};

export default ReportAPI;
