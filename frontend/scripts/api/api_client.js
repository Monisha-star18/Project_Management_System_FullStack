/* we try to create a seprate reusable Axios instance 
so when ever we need to write a api calling we no need to repeate the  common configurations .
We reuse this instance across different API modules */


//Import Base API configuration
import {API_BASE_URL} from "../config.js";

//creating reusable Axios instance. - so it can be used for all the api base  
const apiClient = axios.create ({
    baseURL:API_BASE_URL,
    headers:{"Content-Type": "application/json"},
    timeout: 30000
})

// Runs before EVERY request
apiClient.interceptors.request.use((config) => {
    const token = sessionStorage.getItem("access_token");
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});


export default apiClient
