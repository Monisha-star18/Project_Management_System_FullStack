import AuthAPI from "../api/auth_api.js";
import { showSweetAlert } from "../utils/sweet_alert.js";

const DASHBOARD_PATHS = {
  admin: "./pages/admin_dashboard.html",
  team_lead: "./pages/team_lead_dashboard.html",
  employee: "./pages/employee_dashboard.html"
};

function dashboardPathForRole(role) {
  return DASHBOARD_PATHS[role] || null;
}

async function initializeDashboardLink() {
  const link = document.getElementById("dashboardLink");
  const token = sessionStorage.getItem("access_token");
  if (!link || !token) return;

  try {
    const user = await AuthAPI.get_me(token);
    const dashboardPath = dashboardPathForRole(user?.role);
    if (!dashboardPath) {
      console.error("The sign-in service returned an unsupported role for the dashboard shortcut:", user?.role);
      return;
    }
    link.href = dashboardPath;
    link.hidden = false;
  } catch (error) {
    if (error?.response?.status === 401) {
      sessionStorage.removeItem("access_token");
      return;
    }
    console.error("Unable to validate the existing session for the dashboard shortcut:", error);
  }
}

function initializeHeroAnimation() {
  const animation = document.getElementById("heroAnimation");
  const fallback = document.getElementById("heroAnimationFallback");
  if (!animation || !fallback || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const showAnimation = () => {
    if (!animation.naturalWidth) return;
    fallback.hidden = true;
    animation.hidden = false;
    animation.classList.add("is-loaded");
  };
  const showFallback = () => {
    animation.hidden = true;
    animation.classList.remove("is-loaded");
    fallback.hidden = false;
  };

  animation.addEventListener("load", showAnimation, { once: true });
  animation.addEventListener("error", showFallback, { once: true });
  if (animation.complete) {
    if (animation.naturalWidth) showAnimation();
    else showFallback();
  }
}

function initializeIconTooltips() {
  if (!window.bootstrap?.Tooltip) return;
  document.querySelectorAll(".navbar-toggler[title], .btn-close[title]").forEach((target) => {
    window.bootstrap.Tooltip.getOrCreateInstance(target, {
      container: "body",
      placement: "top",
      trigger: "hover focus"
    });
  });
}

function setInvalid(input, errorElement, message) {
  input.classList.add("is-invalid");
  errorElement.textContent = message;
}

function validateLoginForm(emailInput, passwordInput, emailError, passwordError) {
  emailInput.classList.remove("is-invalid");
  passwordInput.classList.remove("is-invalid");
  emailError.textContent = "";
  passwordError.textContent = "";

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const errors = [];

  if (!email) {
    setInvalid(emailInput, emailError, "Email address is required.");
    errors.push("Enter your work email.");
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setInvalid(emailInput, emailError, "Enter a valid email address.");
    errors.push("Enter a valid work email.");
  }

  if (!password) {
    setInvalid(passwordInput, passwordError, "Password is required.");
    errors.push("Enter your password.");
  }

  return errors;
}

function loginErrorMessage(error) {
  const response = error?.response?.data;
  const serverMessage = response?.message || response?.detail;
  if (Array.isArray(serverMessage)) {
    return serverMessage.map((item) => item.msg || "Invalid input").join("\n");
  }
  if (typeof serverMessage === "string" && serverMessage.trim()) {
    return serverMessage;
  }
  if (error?.code === "ECONNABORTED") {
    return "The sign-in request timed out. Please try again.";
  }
  if (!error?.response) {
    return "Unable to reach the sign-in service. Check that the backend is running and try again.";
  }
  return error?.message || "Unable to sign in. Please check your credentials and try again.";
}

async function showLoginAlert(options) {
  try {
    return await showSweetAlert(options);
  } catch (error) {
    console.error("SweetAlert could not be displayed:", error);
    window.alert([options.title, options.text].filter(Boolean).join("\n\n"));
    return { isConfirmed: true };
  }
}

async function login(email, password, loginButton) {
  const originalLabel = loginButton.textContent;
  loginButton.disabled = true;
  loginButton.textContent = "Signing in…";

  try {
    const response = await AuthAPI.login({ email_id: email, password });
    const token = typeof response?.access_token === "string" ? response.access_token.trim() : "";
    if (!token) {
      throw new Error("The sign-in service did not return an access token.");
    }

    sessionStorage.setItem("access_token", token);
    const user = await AuthAPI.get_me(token);
    const dashboardPath = dashboardPathForRole(user?.role);
    if (!dashboardPath) throw new Error("The sign-in service returned an unsupported user role.");
    await showLoginAlert({
      title: "Signed in successfully",
      text: "Continue to your ProjectSphere dashboard.",
      icon: "success",
      confirmButtonText: "Open dashboard",
      allowOutsideClick: false
    });

    window.location.assign(new URL(dashboardPath, window.location.href).href);
  } catch (error) {
    sessionStorage.removeItem("access_token");
    const message = loginErrorMessage(error);
    document.getElementById("LoginEmpidDesc").textContent = message;
    await showLoginAlert({
      title: "Unable to sign in",
      text: message,
      icon: "error",
      confirmButtonText: "Try again"
    });
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = originalLabel;
  }
}

function attachLoginHandlers() {
  const form = document.getElementById("loginForm");
  if (!form) return;

  const emailInput = document.getElementById("LoginemployeeID");
  const passwordInput = document.getElementById("password");
  const emailError = document.getElementById("LoginEmpidDesc");
  const passwordError = document.getElementById("LoginPasswordDesc");
  const loginButton = document.getElementById("loginBtn");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const errors = validateLoginForm(emailInput, passwordInput, emailError, passwordError);
    if (errors.length) {
      await showLoginAlert({
        title: "Check your sign-in details",
        text: errors.join("\n"),
        icon: "error",
        confirmButtonText: "Review details"
      });
      return;
    }
    await login(emailInput.value.trim(), passwordInput.value, loginButton);
  });

  document.getElementById("clearLoginBtn").addEventListener("click", () => {
    form.reset();
    emailInput.classList.remove("is-invalid");
    passwordInput.classList.remove("is-invalid");
    emailError.textContent = "";
    passwordError.textContent = "";
    emailInput.focus();
  });

  [emailInput, passwordInput].forEach((input) => {
    input.addEventListener("input", () => {
      input.classList.remove("is-invalid");
      if (input === emailInput) emailError.textContent = "";
      if (input === passwordInput) passwordError.textContent = "";
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    initializeIconTooltips();
    initializeDashboardLink();
    initializeHeroAnimation();
    attachLoginHandlers();
  }, { once: true });
} else {
  initializeIconTooltips();
  initializeDashboardLink();
  initializeHeroAnimation();
  attachLoginHandlers();
}
