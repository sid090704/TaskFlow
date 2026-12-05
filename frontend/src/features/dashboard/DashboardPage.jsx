
import { Link } from "react-router-dom";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  FolderKanban,
  ListTodo,
  Plus,
  RefreshCw,
  TrendingUp,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { getProjects } from "../projects/projectApi";
import { getProjectTasks } from "../tasks/taskApi";

import "./dashboard.css";

const STATUS_LABELS = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  IN_REVIEW: "In review",
  DONE: "Completed",
};

function formatDate(dateValue) {
  if (!dateValue) return "No due date";

  return new Date(dateValue).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function isOverdue(task) {
  if (!task.due_date || task.status === "DONE") return false;

  const dueDate = new Date(task.due_date);
  const today = new Date();

  today.setHours(0, 0, 0, 0);
  dueDate.setHours(0, 0, 0, 0);

  return dueDate < today;
}

function DashboardPage() {
  const { user } = useAuth();

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: getProjects,
  });

  const projects = projectsQuery.data || [];

  // Reuse the same query keys as the project task boards.
  const taskQueries = useQueries({
    queries: projects.map((project) => ({
      queryKey: ["project-tasks", String(project.id)],
      queryFn: () => getProjectTasks(project.id),
      enabled: projectsQuery.isSuccess,
    })),
  });

  const isLoading =
    projectsQuery.isLoading ||
    taskQueries.some((query) => query.isLoading);

  const hasTaskError = taskQueries.some((query) => query.isError);

  const allTasks = projects.flatMap((project, index) => {
    const response = taskQueries[index]?.data;

    return (response?.items || []).map((task) => ({
      ...task,
      project_name: project.name,
    }));
  });

  const totalTasks = allTasks.length;
  const inProgress = allTasks.filter(
    (task) => task.status === "IN_PROGRESS"
  ).length;
  const inReview = allTasks.filter(
    (task) => task.status === "IN_REVIEW"
  ).length;
  const completed = allTasks.filter(
    (task) => task.status === "DONE"
  ).length;
  const overdue = allTasks.filter(isOverdue).length;

  const recentTasks = [...allTasks]
    .sort(
      (a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
    )
    .slice(0, 5);

  const projectSummaries = projects.slice(0, 5).map((project) => {
    const projectTasks = allTasks.filter(
      (task) => task.project_id === project.id
    );

    return {
      ...project,
      taskCount: projectTasks.length,
      completedCount: projectTasks.filter(
        (task) => task.status === "DONE"
      ).length,
    };
  });

  if (projectsQuery.isError) {
    return (
      <div className="dashboard-state dashboard-error">
        <AlertCircle size={30} />
        <h2>Unable to load your dashboard</h2>
        <p>
          We couldn't retrieve your projects. Please try again.
        </p>
        <button
          className="btn btn-primary"
          onClick={() => projectsQuery.refetch()}
        >
          <RefreshCw size={16} />
          Try again
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="dashboard-state">
        <div className="dashboard-loader" />
        <p>Preparing your workspace...</p>
      </div>
    );
  }

  return (
    <div className="dashboard-page">
      <section className="dashboard-welcome">
        <div>
          <p className="dashboard-eyebrow">YOUR WORKSPACE</p>
          <h2>
            Welcome back{user?.first_name
              ? `, ${user.first_name}`
              : ""} 👋
          </h2>
          <p>
            Here's an overview of your projects and work.
          </p>
        </div>

        <Link to="/projects" className="btn btn-primary">
          <Plus size={17} />
          Create a project
        </Link>
      </section>

      {hasTaskError && (
        <div className="dashboard-inline-error">
          <AlertCircle size={17} />
          Some project tasks could not be loaded. The statistics
          may be incomplete.
          <button
            type="button"
            onClick={() =>
              taskQueries.forEach((query) => query.refetch())
            }
          >
            Retry
          </button>
        </div>
      )}

      <section className="dashboard-section">
        <div className="dashboard-section-heading">
          <div>
            <h3>Workspace overview</h3>
            <p>Your projects and task progress at a glance.</p>
          </div>
        </div>

        <div className="dashboard-stats-grid">
          <StatCard
            label="Total projects"
            value={projects.length}
            icon={<FolderKanban size={20} />}
            tone="purple"
            description="Projects you're part of"
          />

          <StatCard
            label="Total tasks"
            value={totalTasks}
            icon={<ListTodo size={20} />}
            tone="blue"
            description="Tasks across your projects"
          />

          <StatCard
            label="In progress"
            value={inProgress}
            icon={<TrendingUp size={20} />}
            tone="orange"
            description="Currently being worked on"
          />

          <StatCard
            label="In review"
            value={inReview}
            icon={<Clock3 size={20} />}
            tone="yellow"
            description="Waiting for review"
          />

          <StatCard
            label="Completed"
            value={completed}
            icon={<CheckCircle2 size={20} />}
            tone="green"
            description="Successfully completed"
          />

          <StatCard
            label="Overdue"
            value={overdue}
            icon={<AlertCircle size={20} />}
            tone="red"
            description="Past their due date"
          />
        </div>
      </section>

      <section className="dashboard-content-grid">
        <div className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3>Recent tasks</h3>
              <p>Your latest created tasks.</p>
            </div>

            <Link to="/tasks" className="dashboard-view-link">
              View all <ArrowRight size={15} />
            </Link>
          </div>

          {recentTasks.length === 0 ? (
            <div className="dashboard-empty">
              <ListTodo size={27} />
              <strong>No tasks yet</strong>
              <p>Create a task inside one of your projects to see it here.</p>
            </div>
          ) : (
            <div className="dashboard-task-list">
              {recentTasks.map((task) => (
                <Link
                  key={`${task.project_id}-${task.id}`}
                  to={`/projects/${task.project_id}/tasks/${task.id}`}
                  className="dashboard-task-row"
                >
                  <div className="dashboard-task-main">
                    <strong>{task.title}</strong>
                    <span>{task.project_name}</span>
                  </div>

                  <div className="dashboard-task-meta">
                    <span
                      className={`dashboard-status status-${task.status?.toLowerCase()}`}
                    >
                      {STATUS_LABELS[task.status] || task.status}
                    </span>

                    <span className="dashboard-task-date">
                      {task.due_date
                        ? formatDate(task.due_date)
                        : "No due date"}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3>Your projects</h3>
              <p>Projects in your workspace.</p>
            </div>

            <Link to="/projects" className="dashboard-view-link">
              View all <ArrowRight size={15} />
            </Link>
          </div>

          {projectSummaries.length === 0 ? (
            <div className="dashboard-empty">
              <FolderKanban size={27} />
              <strong>No projects yet</strong>
              <p>Create your first project to get started.</p>
              <Link to="/projects" className="btn btn-primary">
                <Plus size={16} />
                Create project
              </Link>
            </div>
          ) : (
            <div className="dashboard-project-list">
              {projectSummaries.map((project) => {
                const progress =
                  project.taskCount > 0
                    ? Math.round(
                        (project.completedCount / project.taskCount) *
                          100
                      )
                    : 0;

                return (
                  <Link
                    key={project.id}
                    to={`/projects/${project.id}`}
                    className="dashboard-project-row"
                  >
                    <div className="dashboard-project-top">
                      <div className="dashboard-project-icon">
                        <FolderKanban size={18} />
                      </div>

                      <div className="dashboard-project-info">
                        <strong>{project.name}</strong>
                        <span>
                          {project.taskCount}{" "}
                          {project.taskCount === 1 ? "task" : "tasks"}
                        </span>
                      </div>

                      <ArrowRight size={16} />
                    </div>

                    <div className="dashboard-progress-track">
                      <div
                        className="dashboard-progress-fill"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <span className="dashboard-progress-label">
                      {progress}% completed
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value, icon, tone, description }) {
  return (
    <div className="dashboard-stat-card">
      <div className={`dashboard-stat-icon ${tone}`}>
        {icon}
      </div>

      <div className="dashboard-stat-value">{value}</div>
      <div className="dashboard-stat-label">{label}</div>
      <p>{description}</p>
    </div>
  );
}

export default DashboardPage;
