import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import AppProviders from "./providers";
import AppLayout from "../components/layout/AppLayout";
import MyTasksPage from "../features/tasks/MyTasksPage";
import ProjectDetailsPage from "../features/projects/ProjectDetailsPage";
import DashboardPage from "../features/dashboard/DashboardPage";
import LoginPage from "../features/auth/LoginPage";
import RegisterPage from "../features/auth/RegisterPage";
import ProjectsPage from "../features/projects/ProjectsPage";
import ProjectTasksPage from "../features/tasks/ProjectTasksPage";
import TaskDetailsPage from "../features/tasks/TaskDetailsPage";
import NotificationsPage from "../features/notifications/NotificationsPage";
import ProfilePage from "../features/auth/ProfilePage";


import ProtectedRoute, {
  PublicOnlyRoute,
} from "../features/auth/ProtectedRoute";

function PlaceholderPage({ title }) {
  return (
    <div>
      <h2>{title}</h2>
      <p>
        This section will be implemented in the upcoming
        development phase.
      </p>
    </div>
  );
}

function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route
                path="/"
                element={<Navigate to="/dashboard" replace />}
              />

              <Route
                path="/dashboard"
                element={<DashboardPage />}
              />
              <Route
                path="/profile"
                element={<ProfilePage />}
              />
              <Route
                path="/projects"
                element={<ProjectsPage />}
              />

              <Route
                path="/projects/:projectId"
                element={<ProjectDetailsPage />}
              />

              <Route
                path="/projects/:projectId/tasks"
                element={<ProjectTasksPage />}
              />

              <Route
                path="/projects/:projectId/tasks/:taskId"
                element={<TaskDetailsPage />}
              />

              <Route
                path="/tasks"
                element={<MyTasksPage />}
              />

              <Route
                path="/notifications"
                element={<NotificationsPage />}
              />

              <Route
                path="/settings"
                element={<PlaceholderPage title="Settings" />}
              />
            </Route>
          </Route>

          <Route
            path="*"
            element={<Navigate to="/dashboard" replace />}
          />
        </Routes>
      </BrowserRouter>
    </AppProviders>
  );
}

export default App;