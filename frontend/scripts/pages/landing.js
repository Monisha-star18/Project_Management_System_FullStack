import AuthAPI from "../api/auth_api.js";
import { showSweetAlert } from "../utils/sweet_alert.js";

$(document).ready(function () {

    $("#loginForm").on("submit", async function (event) {
        event.preventDefault();

        // Validate login form
        if (!validateLoginForm()) {return;}

        const login_data = { 
            email_id: $("#LoginemployeeID").val().trim(),
            password: $("#password").val()
        };

        // Call login function
        await login(login_data);

    });
});

function validateLoginForm() {
    let isValid = true;
    const email = $("#LoginemployeeID").val().trim();
    const password = $("#password").val();

    $("#LoginemployeeID, #password").removeClass("is-invalid");
    $("#LoginEmpidDesc, #LoginPasswordDesc").text("");

    if (!email) {
        raiseInvalid("#LoginemployeeID", "#LoginEmpidDesc", "Email ID is required");
        isValid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        raiseInvalid("#LoginemployeeID", "#LoginEmpidDesc", "Please enter a valid email address");
        isValid = false;
    }

    if (!password) {
        raiseInvalid("#password", "#LoginPasswordDesc", "Password is required");
        isValid = false;
    } else if (password.length < 3) {
        raiseInvalid("#password", "#LoginPasswordDesc", "Password must contain at least 8 characters");
        isValid = false;
    }

    return isValid;
}

function raiseInvalid(inputSelector, errorSelector, message) {
    $(inputSelector).addClass("is-invalid");
    $(errorSelector).text(message);
}

// Login function
async function login(data) {

    const loginBtn = $("#loginBtn");

    try {

        // Prevent multiple login requests
        loginBtn.prop("disabled", true);

        // Call authentication API
        const login_response = await AuthAPI.login(data);

        console.log("Login successful:", login_response);

        // Extract token
        const token = login_response.access_token;

        if (!token) {
            throw new Error("Access token not received from server");
        }

        // Store token for the current browser session
        sessionStorage.setItem("access_token", token);

        await showSweetAlert({
            title: "Successfully logged in!",
            text: "Redirecting to the admin dashboard...",
            icon: "success",
            timer: 1500,
            timerProgressBar: true,
            showConfirmButton: false
        });

        window.location.href = "./pages/admin_dashboard.html";

    }
    catch (error) {

        console.error("Login failed:", error);

        const message = error.response?.data?.detail ||"Unable to login. Please check your credentials.";

        $("#LoginEmpidDesc").text(message);

    }
    finally {

        // Enable login button again
        loginBtn.prop("disabled", false);
    }


}