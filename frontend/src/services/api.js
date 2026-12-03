import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// The access token is deliberately kept in memory,
// not in localStorage or sessionStorage.
let accessToken = null;

// Shared promise prevents multiple simultaneous requests
// from triggering multiple refresh-token requests.
let refreshPromise = null;

export function setAccessToken(token) {
  accessToken = token;
}

export function clearAccessToken() {
  accessToken = null;
}

function getCsrfToken() {
  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith("csrf_token="));

  return cookie
    ? decodeURIComponent(cookie.substring("csrf_token=".length))
    : null;
}

// Attach the access token to authenticated requests.
api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  return config;
});

// Refresh an expired access token and retry the original request.
api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry
    ) {
      return Promise.reject(error);
    }

    const requestUrl = originalRequest.url || "";

    // Never try to refresh after login, registration,
    // logout, or a failed refresh request.
    const excludedEndpoints = [
      "/auth/login",
      "/auth/register",
      "/auth/refresh",
      "/auth/logout",
    ];

    const isExcludedEndpoint = excludedEndpoints.some(
      (endpoint) => requestUrl.includes(endpoint)
    );

    // Only retry requests that were actually authenticated.
    if (
      isExcludedEndpoint ||
      !accessToken ||
      !originalRequest.headers?.Authorization
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      // If another request has already started refreshing,
      // wait for that same refresh operation.
      if (!refreshPromise) {
        refreshPromise = (async () => {
          const csrfToken = getCsrfToken();

          if (!csrfToken) {
            throw new Error("CSRF token is missing");
          }

          return api.post(
            "/auth/refresh",
            {},
            {
              headers: {
                "X-CSRF-Token": csrfToken,
              },
            }
          );
        })();
      }

      const response = await refreshPromise;

      const newAccessToken = response.data.access_token;

      setAccessToken(newAccessToken);

      // Retry the original request with the new token.
      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      return api(originalRequest);
    } catch (refreshError) {
      clearAccessToken();

      // Notify AuthContext that the session has expired.
      window.dispatchEvent(
        new Event("taskflow:session-expired")
      );

      return Promise.reject(refreshError);
    } finally {
      refreshPromise = null;
    }
  }
);

export default api;