import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getCurrentUser,
  loginUser,
  logoutUser,
  refreshSession,
} from "./authApi";

import {
  setAccessToken,
  clearAccessToken,
} from "../../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const restorationStarted = useRef(false);

  // Restore an existing session when the application starts.
  useEffect(() => {
    if (restorationStarted.current) {
      return;
    }

    restorationStarted.current = true;

    async function restoreSession() {
      try {
        const response = await refreshSession();

        setAccessToken(response.access_token);

        const currentUser = await getCurrentUser();

        setUser(currentUser);
      } catch {
        clearAccessToken();
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  // Listen for session-expired events from the Axios interceptor.
  useEffect(() => {
    const handleSessionExpired = () => {
      clearAccessToken();
      setUser(null);
    };

    window.addEventListener(
      "taskflow:session-expired",
      handleSessionExpired
    );

    return () => {
      window.removeEventListener(
        "taskflow:session-expired",
        handleSessionExpired
      );
    };
  }, []);

  // Log in and retrieve the user's profile.
  const login = async (credentials) => {
    const response = await loginUser(credentials);

    setAccessToken(response.access_token);

    try {
      const currentUser = await getCurrentUser();

      setUser(currentUser);

      return currentUser;
    } catch (error) {
      clearAccessToken();
      setUser(null);
      throw error;
    }
  };

  // Revoke the backend session and clear local state.
  const logout = async () => {
    try {
      await logoutUser();
    } finally {
      clearAccessToken();
      setUser(null);
    }
  };

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside an AuthProvider"
    );
  }

  return context;
}