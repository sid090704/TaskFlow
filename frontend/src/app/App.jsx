import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import AppProviders from "./providers";
import AppLayout from "../components/layout/AppLayout";
import DashboardPage from "../features/dashboard/DashboardPage";

function LoginPage() {
  return <h1>Login Page</h1>;
}

function RegisterPage() {
  return <h1>Register Page</h1>;
}

function PlaceholderPage({ title }) {
  return (
    <div>
      <h2>{title}</h2>
      <p>This section will be implemented in the upcoming development phase.</p>
    </div>
  );
}

function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<AppLayout />}>
            <Route
              path="/"
              element={<Navigate to="/dashboard" replace />}
            />

            <Route path="/dashboard" element={<DashboardPage />} />

            <Route
              path="/projects"
              element={<PlaceholderPage title="Projects" />}
            />

            <Route
              path="/tasks"
              element={<PlaceholderPage title="My Tasks" />}
            />

            <Route
              path="/notifications"
              element={<PlaceholderPage title="Notifications" />}
            />

            <Route
              path="/settings"
              element={<PlaceholderPage title="Settings" />}
            />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProviders>
  );
}

export default App;