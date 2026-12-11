import BaseAPI from "./base_api.js";

const AuthAPI = {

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

    get_me: async (token) => {

        return await BaseAPI.get(
            "/auth/me",
            {headers: {"Authorization": `Bearer ${token}`}}
        );
    }

};

export default AuthAPI;