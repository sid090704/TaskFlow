import { useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import {
    ArrowLeft,
    CalendarDays,
    Check,
    ChevronDown,
    CircleAlert,
    ClipboardList,
    Plus,
    Search,
    UserRound,
    X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import ProjectLabelsPanel from "../labels/ProjectLabelsPanel";
import {
    createTask,
    getTaskMembers,
    getProjectTasks,
    updateTask,
} from "./taskApi";

import "./tasks.css";

const STATUSES = [
    {
        value: "TODO",
        label: "To Do",
        description: "Tasks waiting to be started",
    },
    {
        value: "IN_PROGRESS",
        label: "In Progress",
        description: "Currently being worked on",
    },
    {
        value: "IN_REVIEW",
        label: "In Review",
        description: "Ready for review",
    },
    {
        value: "DONE",
        label: "Done",
        description: "Completed tasks",
    },
];

const PRIORITIES = [
    { value: "LOW", label: "Low" },
    { value: "MEDIUM", label: "Medium" },
    { value: "HIGH", label: "High" },
    { value: "URGENT", label: "Urgent" },
];

const taskSchema = z.object({
    title: z
        .string()
        .trim()
        .min(3, "Task title must contain at least 3 characters")
        .max(200, "Task title cannot exceed 200 characters"),
    description: z.string().optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]),
    assignee_id: z.string().optional(),
    due_date: z.string().optional(),
});

function getErrorMessage(error) {
    const detail = error?.response?.data?.detail;

    if (typeof detail === "string") {
        return detail;
    }

    if (Array.isArray(detail)) {
        return detail.map((item) => item.msg).join(", ");
    }

    return "Something went wrong. Please try again.";
}

function formatDate(dateString) {
    if (!dateString) return null;

    return new Date(dateString).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

function getMemberName(member) {
    return `${member.first_name} ${member.last_name}`.trim();
}

function TaskCard({ task, members, projectId, onStatusChange }) {
    const assignedMember = members.find(
        (member) => member.user_id === task.assignee_id
    );

    return (
        <article className="task-card">
            <div className="task-card-top">
                <span
                    className={`task-priority priority-${task.priority.toLowerCase()}`}
                >
                    {task.priority}
                </span>

                <span className="task-id">#{task.id}</span>
            </div>

            <h3 className="task-card-title">{task.title}</h3>

            {task.description && (
                <p className="task-card-description">
                    {task.description}
                </p>
            )}
            {task.labels?.length > 0 && (
                <div className="task-card-labels">
                    {task.labels.map((label) => (
                        <span
                            key={label.id}
                            className="label-pill"
                            style={{
                                "--label-color": label.color || "#64748B",
                            }}
                        >
                            {label.name}
                        </span>
                    ))}
                </div>
            )}
            <Link
                className="task-open-link"
                to={`/projects/${projectId}/tasks/${task.id}`}
            >
                View task details →
            </Link>

            <div className="task-card-meta">
                <div className="task-meta-item">
                    <UserRound size={14} />
                    <span>
                        {assignedMember
                            ? getMemberName(assignedMember)
                            : "Unassigned"}
                    </span>
                </div>

                {task.due_date && (
                    <div className="task-meta-item">
                        <CalendarDays size={14} />
                        <span>{formatDate(task.due_date)}</span>
                    </div>
                )}
            </div>

            <div className="task-card-status">
                <label htmlFor={`status-${task.id}`}>Status</label>

                <div className="task-status-select">
                    <select
                        id={`status-${task.id}`}
                        value={task.status}
                        onChange={(event) =>
                            onStatusChange(task.id, event.target.value)
                        }
                    >
                        {STATUSES.map((status) => (
                            <option key={status.value} value={status.value}>
                                {status.label}
                            </option>
                        ))}
                    </select>

                    <ChevronDown size={14} />
                </div>
            </div>
        </article>
    );
}

function CreateTaskForm({
    projectId,
    members,
    onClose,
}) {
    const queryClient = useQueryClient();
    const [serverError, setServerError] = useState("");

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(taskSchema),
        defaultValues: {
            title: "",
            description: "",
            priority: "MEDIUM",
            assignee_id: "",
            due_date: "",
        },
    });

    const createMutation = useMutation({
        mutationFn: (taskData) =>
            createTask(projectId, taskData),

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ["project-tasks", projectId],
            });

            reset();
            onClose();
        },

        onError: (error) => {
            setServerError(getErrorMessage(error));
        },
    });

    function onSubmit(values) {
        setServerError("");

        const taskData = {
            title: values.title,
            description: values.description?.trim() || null,
            priority: values.priority,
            assignee_id: values.assignee_id
                ? Number(values.assignee_id)
                : null,
            due_date: values.due_date
                ? new Date(
                    `${values.due_date}T00:00:00`
                ).toISOString()
                : null,
        };

        createMutation.mutate(taskData);
    }

    return (
        <div className="task-modal-backdrop">
            <div
                className="task-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="create-task-heading"
            >
                <div className="task-modal-header">
                    <div>
                        <span className="task-modal-eyebrow">
                            PROJECT TASK
                        </span>
                        <h2 id="create-task-heading">Create a task</h2>
                        <p>Add a new task to this project.</p>
                    </div>

                    <button
                        type="button"
                        className="task-icon-button"
                        onClick={onClose}
                        aria-label="Close"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form
                    className="task-form"
                    onSubmit={handleSubmit(onSubmit)}
                >
                    <div className="task-form-field">
                        <label htmlFor="task-title">Task title</label>
                        <input
                            id="task-title"
                            placeholder="e.g. Design the dashboard"
                            {...register("title")}
                        />
                        {errors.title && (
                            <span className="task-field-error">
                                {errors.title.message}
                            </span>
                        )}
                    </div>

                    <div className="task-form-field">
                        <label htmlFor="task-description">
                            Description
                        </label>
                        <textarea
                            id="task-description"
                            rows={3}
                            placeholder="Describe what needs to be done..."
                            {...register("description")}
                        />
                    </div>

                    <div className="task-form-grid">
                        <div className="task-form-field">
                            <label htmlFor="task-priority">Priority</label>
                            <select
                                id="task-priority"
                                {...register("priority")}
                            >
                                {PRIORITIES.map((priority) => (
                                    <option
                                        key={priority.value}
                                        value={priority.value}
                                    >
                                        {priority.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="task-form-field">
                            <label htmlFor="task-assignee">Assignee</label>
                            <select
                                id="task-assignee"
                                {...register("assignee_id")}
                            >
                                <option value="">Unassigned</option>

                                {members.map((member) => (
                                    <option
                                        key={member.user_id}
                                        value={member.user_id}
                                    >
                                        {getMemberName(member)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="task-form-field">
                        <label htmlFor="task-due-date">Due date</label>
                        <input
                            id="task-due-date"
                            type="date"
                            {...register("due_date")}
                        />
                    </div>

                    {serverError && (
                        <div className="task-form-error">
                            <CircleAlert size={16} />
                            <span>{serverError}</span>
                        </div>
                    )}

                    <div className="task-modal-actions">
                        <button
                            type="button"
                            className="button button-secondary"
                            onClick={onClose}
                            disabled={createMutation.isPending}
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            className="button button-primary"
                            disabled={createMutation.isPending}
                        >
                            <Plus size={16} />
                            {createMutation.isPending
                                ? "Creating..."
                                : "Create task"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function ProjectTasksPage() {
    const { projectId } = useParams();
    const queryClient = useQueryClient();

    const [showCreateForm, setShowCreateForm] = useState(false);
    const [search, setSearch] = useState("");
    const [priorityFilter, setPriorityFilter] = useState("ALL");
    const [statusError, setStatusError] = useState("");

    const tasksQuery = useQuery({
        queryKey: ["project-tasks", projectId],
        queryFn: () => getProjectTasks(projectId),
        enabled: Boolean(projectId),
    });

    const membersQuery = useQuery({
        queryKey: ["project-members", projectId],
        queryFn: () => getTaskMembers(projectId),
        enabled: Boolean(projectId),
    });

    const statusMutation = useMutation({
        mutationFn: ({ taskId, status }) =>
            updateTask(projectId, taskId, { status }),

        onSuccess: () => {
            setStatusError("");

            queryClient.invalidateQueries({
                queryKey: ["project-tasks", projectId],
            });
        },

        onError: (error) => {
            setStatusError(getErrorMessage(error));
        },
    });

    const tasks = tasksQuery.data?.items ?? [];
    const members = membersQuery.data ?? [];

    const filteredTasks = useMemo(() => {
        return tasks.filter((task) => {
            const matchesSearch =
                !search ||
                task.title.toLowerCase().includes(search.toLowerCase()) ||
                (task.description ?? "")
                    .toLowerCase()
                    .includes(search.toLowerCase());

            const matchesPriority =
                priorityFilter === "ALL" ||
                task.priority === priorityFilter;

            return matchesSearch && matchesPriority;
        });
    }, [tasks, search, priorityFilter]);

    const tasksByStatus = useMemo(() => {
        return STATUSES.reduce((groups, status) => {
            groups[status.value] = filteredTasks.filter(
                (task) => task.status === status.value
            );

            return groups;
        }, {});
    }, [filteredTasks]);

    function handleStatusChange(taskId, status) {
        statusMutation.mutate({ taskId, status });
    }

    if (tasksQuery.isLoading || membersQuery.isLoading) {
        return (
            <div className="tasks-page-state">
                <div className="loading-spinner" />
                <p>Loading your project tasks...</p>
            </div>
        );
    }

    if (tasksQuery.isError || membersQuery.isError) {
        return (
            <div className="tasks-page-state">
                <CircleAlert size={30} />
                <h2>Unable to load the task board</h2>
                <p>
                    {getErrorMessage(
                        tasksQuery.error ?? membersQuery.error
                    )}
                </p>
                <button
                    className="button button-primary"
                    onClick={() => {
                        tasksQuery.refetch();
                        membersQuery.refetch();
                    }}
                >
                    Try again
                </button>
            </div>
        );
    }

    return (
        <div className="tasks-page">
            <div className="tasks-page-header">
                <div>
                    <Link
                        to={`/projects/${projectId}`}
                        className="tasks-back-link"
                    >
                        <ArrowLeft size={16} />
                        Back to project
                    </Link>

                    <div className="tasks-heading">
                        <div className="tasks-heading-icon">
                            <ClipboardList size={23} />
                        </div>

                        <div>
                            <h1>Task board</h1>
                            <p>
                                Organize work, track progress, and keep your
                                project moving.
                            </p>
                        </div>
                    </div>
                </div>

                <button
                    className="button button-primary"
                    onClick={() => setShowCreateForm(true)}
                >
                    <Plus size={17} />
                    Create task
                </button>
            </div>

            <div className="tasks-toolbar">
                <div className="tasks-search">
                    <Search size={17} />
                    <input
                        type="search"
                        placeholder="Search tasks..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </div>

                <select
                    className="tasks-filter"
                    value={priorityFilter}
                    onChange={(event) =>
                        setPriorityFilter(event.target.value)
                    }
                    aria-label="Filter by priority"
                >
                    <option value="ALL">All priorities</option>
                    {PRIORITIES.map((priority) => (
                        <option
                            key={priority.value}
                            value={priority.value}
                        >
                            {priority.label} priority
                        </option>
                    ))}
                </select>

                <span className="tasks-total">
                    {filteredTasks.length}{" "}
                    {filteredTasks.length === 1 ? "task" : "tasks"}
                </span>
            </div>
            <ProjectLabelsPanel
                projectId={projectId}
                members={members}
            />

            {statusError && (
                <div className="task-board-error">
                    <CircleAlert size={16} />
                    <span>{statusError}</span>
                    <button
                        type="button"
                        onClick={() => setStatusError("")}
                        aria-label="Dismiss error"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            <div className="kanban-board">
                {STATUSES.map((status) => {
                    const columnTasks = tasksByStatus[status.value] ?? [];

                    return (
                        <section
                            className={`kanban-column column-${status.value.toLowerCase()}`}
                            key={status.value}
                        >
                            <div className="kanban-column-header">
                                <div>
                                    <div className="kanban-column-title">
                                        <span className="kanban-status-dot" />
                                        <h2>{status.label}</h2>
                                        <span className="kanban-count">
                                            {columnTasks.length}
                                        </span>
                                    </div>

                                    <p>{status.description}</p>
                                </div>

                                {status.value === "TODO" && (
                                    <button
                                        type="button"
                                        className="task-column-add"
                                        onClick={() => setShowCreateForm(true)}
                                        aria-label="Add task"
                                    >
                                        <Plus size={17} />
                                    </button>
                                )}
                            </div>

                            <div className="kanban-column-content">
                                {columnTasks.length > 0 ? (
                                    columnTasks.map((task) => (
                                        <TaskCard
                                            key={task.id}
                                            task={task}
                                            members={members}
                                            projectId={projectId}
                                            onStatusChange={handleStatusChange}
                                        />
                                    ))
                                ) : (
                                    <div className="kanban-empty">
                                        <Check size={19} />
                                        <span>No tasks here</span>
                                    </div>
                                )}
                            </div>
                        </section>
                    );
                })}
            </div>

            {showCreateForm && (
                <CreateTaskForm
                    projectId={projectId}
                    members={members}
                    onClose={() => setShowCreateForm(false)}
                />
            )}
        </div>
    );
}

export default ProjectTasksPage;