/*decalare all the common API methods so we can reuse them all over the project  */


// Import configured Axios instance
import apiClient from "./api_client.js";

// Common API methods
const BaseAPI = {

    //get method base
    get : async (endpoint,config = {}) => {
        const response = await apiClient.get(endpoint,config);
        return response.data;        
    },

    //post method base
    post : async (endpoint,data,config = {}) => {
        const response = await apiClient.post(endpoint,data,config);
        return response.data;
    },

    //put method base
    put : async (endpoint,data,config = {}) => {
        const response = await apiClient.put(endpoint,data,config);
        return response.data;
    },

    //patch method base 
    patch : async (endpoint,data,config = {}) => {
        const response = await apiClient.patch(endpoint,data,config);
        return response.data;
    },

    //delete method base
    delete : async (endpoint,config = {}) => {
        const response = await apiClient.delete(endpoint,config);
        return response.data;        
    },


};

export default BaseAPI