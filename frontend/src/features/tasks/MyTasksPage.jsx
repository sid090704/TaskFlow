
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FolderKanban,
  Search,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { getProjects } from "../projects/projectApi";
import { getProjectTasks, updateTask } from "./taskApi";

import "./my-tasks.css";

const STATUSES = [
  { value: "TODO", label: "To Do" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "IN_REVIEW", label: "In Review" },
  { value: "DONE", label: "Done" },
];

const PRIORITIES = [
  { value: "LOW", label: "Low" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HIGH", label: "High" },
  { value: "URGENT", label: "Urgent" },
];

function getErrorMessage(error) {
  const detail = error?.response?.data?.detail;

  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg).join(", ");
  }

  return "Something went wrong. Please try again.";
}

function formatDate(value) {
  if (!value) return "No due date";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Invalid date";

  return date.toLocaleDateString("en-IN", {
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

function MyTasksPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [errorMessage, setErrorMessage] = useState("");

  const projectsQuery = useQuery({
    queryKey: ["my-projects"],
    queryFn: getProjects,
  });

  const projects = projectsQuery.data ?? [];

  const tasksQuery = useQuery({
    queryKey: ["my-tasks", user?.id, projects.map((project) => project.id)],
    enabled: Boolean(user?.id) && projectsQuery.isSuccess,
    queryFn: async () => {
      if (projects.length === 0) return [];

      const results = await Promise.all(
        projects.map(async (project) => {
          const response = await getProjectTasks(project.id, {
            assignee_id: user.id,
          });

          return (response.items ?? []).map((task) => ({
            ...task,
            project_name: project.name,
          }));
        })
      );

      return results.flat();
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ projectId, taskId, status }) =>
      updateTask(projectId, taskId, { status }),

    onSuccess: () => {
      setErrorMessage("");

      queryClient.invalidateQueries({
        queryKey: ["my-tasks"],
      });

      queryClient.invalidateQueries({
        queryKey: ["project-tasks"],
      });
    },

    onError: (error) => {
      setErrorMessage(getErrorMessage(error));
    },
  });

  const tasks = tasksQuery.data ?? [];

  const filteredTasks = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    return tasks.filter((task) => {
      const matchesSearch =
        !searchTerm ||
        task.title.toLowerCase().includes(searchTerm) ||
        (task.description ?? "").toLowerCase().includes(searchTerm) ||
        task.project_name.toLowerCase().includes(searchTerm);

      const matchesStatus =
        statusFilter === "ALL" || task.status === statusFilter;

      const matchesPriority =
        priorityFilter === "ALL" ||
        task.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  const summary = useMemo(() => {
    return {
      total: tasks.length,
      inProgress: tasks.filter(
        (task) => task.status === "IN_PROGRESS"
      ).length,
      inReview: tasks.filter(
        (task) => task.status === "IN_REVIEW"
      ).length,
      completed: tasks.filter(
        (task) => task.status === "DONE"
      ).length,
      overdue: tasks.filter(isOverdue).length,
    };
  }, [tasks]);

  const handleStatusChange = (task, status) => {
    statusMutation.mutate({
      projectId: task.project_id,
      taskId: task.id,
      status,
    });
  };

  if (projectsQuery.isLoading || tasksQuery.isLoading) {
    return (
      <div className="my-tasks-state">
        <div className="loading-spinner" />
        <p>Loading your tasks...</p>
      </div>
    );
  }

  if (projectsQuery.isError || tasksQuery.isError) {
    return (
      <div className="my-tasks-state">
        <AlertCircle size={30} />
        <h2>Unable to load your tasks</h2>
        <p>
          {getErrorMessage(
            projectsQuery.error ?? tasksQuery.error
          )}
        </p>
        <button
          className="button button-primary"
          type="button"
          onClick={() => {
            projectsQuery.refetch();
            tasksQuery.refetch();
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="my-tasks-page">
      <div className="my-tasks-heading">
        <div>
          <p className="my-tasks-eyebrow">PERSONAL WORKSPACE</p>
          <h1>My Tasks</h1>
          <p>
            Everything assigned to you, across all your projects.
          </p>
        </div>

        <div className="my-tasks-heading-icon">
          <ClipboardList size={25} />
        </div>
      </div>

      <div className="my-tasks-summary">
        <SummaryCard
          icon={ClipboardList}
          label="Assigned to me"
          value={summary.total}
          tone="purple"
        />
        <SummaryCard
          icon={Activity}
          label="In progress"
          value={summary.inProgress}
          tone="blue"
        />
        <SummaryCard
          icon={Clock3}
          label="In review"
          value={summary.inReview}
          tone="orange"
        />
        <SummaryCard
          icon={CheckCircle2}
          label="Completed"
          value={summary.completed}
          tone="green"
        />
        <SummaryCard
          icon={AlertCircle}
          label="Overdue"
          value={summary.overdue}
          tone="red"
        />
      </div>

      <div className="my-tasks-toolbar">
        <div className="my-tasks-search">
          <Search size={17} />
          <input
            type="search"
            placeholder="Search tasks or projects..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          aria-label="Filter by status"
        >
          <option value="ALL">All statuses</option>
          {STATUSES.map((status) => (
            <option key={status.value} value={status.value}>
              {status.label}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(event) => setPriorityFilter(event.target.value)}
          aria-label="Filter by priority"
        >
          <option value="ALL">All priorities</option>
          {PRIORITIES.map((priority) => (
            <option key={priority.value} value={priority.value}>
              {priority.label} priority
            </option>
          ))}
        </select>

        <span className="my-tasks-result-count">
          {filteredTasks.length}{" "}
          {filteredTasks.length === 1 ? "task" : "tasks"}
        </span>
      </div>

      {errorMessage && (
        <div className="my-tasks-error">
          <AlertCircle size={16} />
          <span>{errorMessage}</span>
        </div>
      )}

      {filteredTasks.length === 0 ? (
        <div className="my-tasks-empty">
          <div className="my-tasks-empty-icon">
            <CheckCircle2 size={27} />
          </div>

          <h2>
            {tasks.length === 0
              ? "You're all clear"
              : "No matching tasks"}
          </h2>

          <p>
            {tasks.length === 0
              ? "Tasks assigned to you across your projects will appear here."
              : "Try changing your search or filters to find your tasks."}
          </p>

          {tasks.length > 0 && (
            <button
              type="button"
              className="my-tasks-clear-filters"
              onClick={() => {
                setSearch("");
                setStatusFilter("ALL");
                setPriorityFilter("ALL");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="my-tasks-list">
          {filteredTasks.map((task) => (
            <Link
                  to={`/projects/${task.project_id}/tasks/${task.id}`}
                  className="my-task-title"
                >
            <article className="my-task-card" key={task.id}>
              <div className="my-task-card-main">
                <div className="my-task-project">
                  <FolderKanban size={14} />
                  <span>{task.project_name}</span>
                  <span className="my-task-id">#{task.id}</span>
                </div>

                <Link
                  to={`/projects/${task.project_id}/tasks/${task.id}`}
                  className="my-task-title"
                >
                  {task.title}
                </Link>

                {task.description && (
                  <p className="my-task-description">
                    {task.description}
                  </p>
                )}

                {task.labels?.length > 0 && (
                  <div className="my-task-labels">
                    {task.labels.map((label) => (
                      <span
                        key={label.id}
                        className="my-task-label"
                        style={{
                          "--label-color": label.color || "#64748B",
                        }}
                      >
                        {label.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="my-task-card-meta">
                <span
                  className={`my-task-priority priority-${task.priority.toLowerCase()}`}
                >
                  {task.priority}
                </span>

                <span
                  className={`my-task-due ${
                    isOverdue(task) ? "is-overdue" : ""
                  }`}
                >
                  <CalendarDays size={14} />
                  {isOverdue(task)
                    ? `Overdue · ${formatDate(task.due_date)}`
                    : formatDate(task.due_date)}
                </span>

                <select
                  className={`my-task-status status-${task.status.toLowerCase()}`}
                  value={task.status}
                  onChange={(event) =>
                    handleStatusChange(task, event.target.value)
                  }
                  disabled={statusMutation.isPending}
                  aria-label={`Change status for ${task.title}`}
                >
                  {STATUSES.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </div>
            </article>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, tone }) {
  return (
    <div className="my-tasks-summary-card">
      <div className={`my-tasks-summary-icon tone-${tone}`}>
        <Icon size={19} />
      </div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

export default MyTasksPage;
