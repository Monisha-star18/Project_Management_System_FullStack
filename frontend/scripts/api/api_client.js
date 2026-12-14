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

export default apiClient
