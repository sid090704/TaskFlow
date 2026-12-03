import api from "../../services/api";

export async function registerUser(userData) {
  const response = await api.post("/auth/register", userData);
  return response.data;
}

export async function loginUser(credentials) {
  const response = await api.post("/auth/login", credentials);
  return response.data;
}

export async function getCurrentUser() {
  const response = await api.get("/users/me");
  return response.data;
}

function getCsrfToken() {
  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith("csrf_token="));

  return cookie ? decodeURIComponent(cookie.split("=")[1]) : null;
}

export async function refreshSession() {
  const csrfToken = getCsrfToken();

  if (!csrfToken) {
    throw new Error("CSRF token is missing");
  }

  const response = await api.post(
    "/auth/refresh",
    {},
    {
      headers: {
        "X-CSRF-Token": csrfToken,
      },
    }
  );

  return response.data;
}

export async function logoutUser() {
  const csrfToken = getCsrfToken();

  if (!csrfToken) {
    throw new Error("CSRF token is missing");
  }

  await api.post(
    "/auth/logout",
    {},
    {
      headers: {
        "X-CSRF-Token": csrfToken,
      },
    }
  );
}