import BaseAPI from "./base_api.js";

const AuthAPI = {

    //login end point
    login: async (data) => {

        // Convert data into form-encoded format
        const formData = new URLSearchParams();

        formData.append("username", data.email_id);
        formData.append("password", data.password);

        return await BaseAPI.post(
            "/auth/login",
            formData,
            {headers: {"Content-Type": "application/x-www-form-urlencoded"}}
        );
    },

    //returns their profile
    get_me: async () => {
        return await BaseAPI.get("/auth/me");
    }

};

export default AuthAPI;