import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    ArrowLeft,
    CalendarDays,
    CircleAlert,
    ClipboardList,
    LoaderCircle,
    Save,
    Trash2,
    UserRound,
} from "lucide-react";
import AttachmentsSection from "../attachments/AttachmentsSection";
import TaskLabelsSection from "../labels/TaskLabelsSection";
import { useAuth } from "../auth/AuthContext";
import {
    deleteTask,
    getTaskDetails,
    getTaskMembers,
    updateTask,
} from "./taskApi";
import CommentsSection from "../comments/CommentsSection";
import "./task-details.css";

const taskSchema = z.object({
    title: z.string().trim()
        .min(3, "Title must contain at least 3 characters")
        .max(200, "Title cannot exceed 200 characters"),
    description: z.string().optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]),
    status: z.enum(["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]),
    assignee_id: z.string().optional(),
    due_date: z.string().optional(),
});

const STATUS_OPTIONS = [
    { value: "TODO", label: "To Do" },
    { value: "IN_PROGRESS", label: "In Progress" },
    { value: "IN_REVIEW", label: "In Review" },
    { value: "DONE", label: "Done" },
];

const PRIORITY_OPTIONS = [
    { value: "LOW", label: "Low" },
    { value: "MEDIUM", label: "Medium" },
    { value: "HIGH", label: "High" },
    { value: "URGENT", label: "Urgent" },
];

function getErrorMessage(error, fallback) {
    const detail = error?.response?.data?.detail;

    if (typeof detail === "string") {
        return detail;
    }

    if (Array.isArray(detail)) {
        return detail.map((item) => item.msg).join(", ");
    }

    return fallback;
}

function toDateInputValue(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getMemberName(member) {
    return `${member.first_name} ${member.last_name}`.trim();
}

function TaskDetailsPage() {
    const { projectId, taskId } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { user } = useAuth();

    const [pageError, setPageError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");

    const taskQuery = useQuery({
        queryKey: ["task", projectId, taskId],
        queryFn: () => getTaskDetails(projectId, taskId),
        enabled: Boolean(projectId && taskId),
    });

    const membersQuery = useQuery({
        queryKey: ["project-members", projectId],
        queryFn: () => getTaskMembers(projectId),
        enabled: Boolean(projectId),
    });

    const task = taskQuery.data;
    const members = membersQuery.data ?? [];

    const currentMembership = members.find(
        (member) => member.user_id === user?.id
    );

    const canDelete =
        currentMembership?.role === "OWNER" ||
        currentMembership?.role === "MANAGER";

    const memberOptions = useMemo(
        () =>
            members.map((member) => ({
                id: String(member.user_id),
                name: getMemberName(member),
            })),
        [members]
    );

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isDirty },
    } = useForm({
        resolver: zodResolver(taskSchema),
        defaultValues: {
            title: "",
            description: "",
            priority: "MEDIUM",
            status: "TODO",
            assignee_id: "",
            due_date: "",
        },
    });

    useEffect(() => {
        if (!task) return;

        reset({
            title: task.title ?? "",
            description: task.description ?? "",
            priority: task.priority,
            status: task.status,
            assignee_id: task.assignee_id
                ? String(task.assignee_id)
                : "",
            due_date: toDateInputValue(task.due_date),
        });
    }, [task, reset]);

    const updateMutation = useMutation({
        mutationFn: (values) => {
            const payload = {
                title: values.title,
                description: values.description?.trim() || null,
                priority: values.priority,
                status: values.status,
                assignee_id: values.assignee_id
                    ? Number(values.assignee_id)
                    : null,
                due_date: values.due_date
                    ? new Date(
                        `${values.due_date}T00:00:00`
                    ).toISOString()
                    : null,
            };

            return updateTask(projectId, taskId, payload);
        },

        onSuccess: (updatedTask) => {
            queryClient.setQueryData(
                ["task", projectId, taskId],
                updatedTask
            );

            queryClient.invalidateQueries({
                queryKey: ["project-tasks", projectId],
            });

            reset({
                title: updatedTask.title ?? "",
                description: updatedTask.description ?? "",
                priority: updatedTask.priority,
                status: updatedTask.status,
                assignee_id: updatedTask.assignee_id
                    ? String(updatedTask.assignee_id)
                    : "",
                due_date: toDateInputValue(updatedTask.due_date),
            });

            setPageError("");
            setSuccessMessage("Task changes saved successfully.");
        },

        onError: (error) => {
            setSuccessMessage("");
            setPageError(
                getErrorMessage(error, "Could not update this task.")
            );
        },
    });

    const deleteMutation = useMutation({
        mutationFn: () => deleteTask(projectId, taskId),

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ["project-tasks", projectId],
            });

            queryClient.removeQueries({
                queryKey: ["task", projectId, taskId],
            });

            navigate(`/projects/${projectId}/tasks`, {
                replace: true,
            });
        },

        onError: (error) => {
            setPageError(
                getErrorMessage(error, "Could not delete this task.")
            );
        },
    });

    function handleDelete() {
        const confirmed = window.confirm(
            `Delete "${task.title}"? This action cannot be undone.`
        );

        if (confirmed) {
            setPageError("");
            deleteMutation.mutate();
        }
    }

    if (taskQuery.isLoading || membersQuery.isLoading) {
        return (
            <div className="td-state">
                <LoaderCircle size={30} className="td-spin" />
                <p>Loading task details...</p>
            </div>
        );
    }

    if (taskQuery.isError || membersQuery.isError || !task) {
        return (
            <div className="td-state td-error-state">
                <CircleAlert size={30} />
                <h2>Unable to load this task</h2>
                <p>
                    {getErrorMessage(
                        taskQuery.error || membersQuery.error,
                        "The task may not exist, or you may not have access to it."
                    )}
                </p>
                <Link
                    to={`/projects/${projectId}/tasks`}
                    className="button button-secondary"
                >
                    <ArrowLeft size={16} />
                    Back to task board
                </Link>
            </div>
        );
    }

    return (
        <div className="task-details-page">
            <Link
                to={`/projects/${projectId}/tasks`}
                className="td-back-link"
            >
                <ArrowLeft size={16} />
                Back to task board
            </Link>

            <div className="td-page-header">
                <div className="td-heading">
                    <div className="td-heading-icon">
                        <ClipboardList size={23} />
                    </div>

                    <div>
                        <span className="td-eyebrow">
                            TASK #{task.id}
                        </span>
                        <h1>Task details</h1>
                        <p>View and update this project's task.</p>
                    </div>
                </div>

                {canDelete && (
                    <button
                        type="button"
                        className="button button-danger"
                        onClick={handleDelete}
                        disabled={deleteMutation.isPending}
                    >
                        {deleteMutation.isPending ? (
                            <LoaderCircle size={16} className="td-spin" />
                        ) : (
                            <Trash2 size={16} />
                        )}
                        Delete task
                    </button>
                )}
            </div>

            <div className="td-content">
                <section className="td-form-card">
                    <div className="td-card-heading">
                        <div>
                            <h2>Edit task</h2>
                            <p>Update the task information and workflow status.</p>
                        </div>
                    </div>


                    <form
                        className="td-form"
                        onSubmit={handleSubmit((values) => {
                            setPageError("");
                            setSuccessMessage("");
                            updateMutation.mutate(values);
                        })}
                    >
                        <div className="td-field">
                            <label htmlFor="td-title">Task title</label>
                            <input
                                id="td-title"
                                {...register("title")}
                                placeholder="Enter a task title"
                            />
                            {errors.title && (
                                <span className="td-field-error">
                                    {errors.title.message}
                                </span>
                            )}
                        </div>

                        <div className="td-field">
                            <label htmlFor="td-description">Description</label>
                            <textarea
                                id="td-description"
                                rows={5}
                                {...register("description")}
                                placeholder="Describe the task..."
                            />
                        </div>

                        <div className="td-form-grid">
                            <div className="td-field">
                                <label htmlFor="td-status">Status</label>
                                <select id="td-status" {...register("status")}>
                                    {STATUS_OPTIONS.map((option) => (
                                        <option
                                            key={option.value}
                                            value={option.value}
                                        >
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="td-field">
                                <label htmlFor="td-priority">Priority</label>
                                <select
                                    id="td-priority"
                                    {...register("priority")}
                                >
                                    {PRIORITY_OPTIONS.map((option) => (
                                        <option
                                            key={option.value}
                                            value={option.value}
                                        >
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="td-field">
                                <label htmlFor="td-assignee">Assignee</label>
                                <select
                                    id="td-assignee"
                                    {...register("assignee_id")}
                                >
                                    <option value="">Unassigned</option>
                                    {memberOptions.map((member) => (
                                        <option key={member.id} value={member.id}>
                                            {member.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="td-field">
                                <label htmlFor="td-due-date">Due date</label>
                                <div className="td-date-input">
                                    <CalendarDays size={16} />
                                    <input
                                        id="td-due-date"
                                        type="date"
                                        {...register("due_date")}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="td-task-meta">
                            <div>
                                <UserRound size={15} />
                                <span>
                                    Created by {task.creator.first_name} {task.creator.last_name}
                                </span>
                            </div>
                            <div>
                                <CalendarDays size={15} />
                                <span>
                                    Created{" "}
                                    {new Date(task.created_at).toLocaleDateString(
                                        "en-IN",
                                        {
                                            day: "numeric",
                                            month: "short",
                                            year: "numeric",
                                        }
                                    )}
                                </span>
                            </div>
                            {task.completed_at && (
                                <div>
                                    <CalendarDays size={15} />
                                    <span>
                                        Completed{" "}
                                        {new Date(task.completed_at).toLocaleDateString(
                                            "en-IN"
                                        )}
                                    </span>
                                </div>
                            )}
                        </div>

                        {pageError && (
                            <div className="td-alert td-alert-error" role="alert">
                                <CircleAlert size={17} />
                                {pageError}
                            </div>
                        )}

                        {successMessage && (
                            <div className="td-alert td-alert-success" role="status">
                                {successMessage}
                            </div>
                        )}

                        <div className="td-form-actions">
                            <button
                                type="button"
                                className="button button-secondary"
                                onClick={() => reset()}
                                disabled={!isDirty || updateMutation.isPending}
                            >
                                Discard changes
                            </button>

                            <button
                                type="submit"
                                className="button button-primary"
                                disabled={!isDirty || updateMutation.isPending}
                            >
                                {updateMutation.isPending ? (
                                    <LoaderCircle size={16} className="td-spin" />
                                ) : (
                                    <Save size={16} />
                                )}
                                Save changes
                            </button>
                        </div>
                    </form>
                </section>


                <aside className="td-side-card">
                    <h3>Task information</h3>

                    <div className="td-side-row">
                        <span>Task ID</span>
                        <strong>#{task.id}</strong>
                    </div>

                    <div className="td-side-row">
                        <span>Project</span>
                        <strong>#{task.project_id}</strong>
                    </div>

                    <div className="td-side-row">
                        <span>Current status</span>
                        <strong className={`td-status td-status-${task.status.toLowerCase()}`}>
                            {STATUS_OPTIONS.find(
                                (item) => item.value === task.status
                            )?.label ?? task.status}
                        </strong>
                    </div>

                    <div className="td-side-row">
                        <span>Current priority</span>
                        <strong>{task.priority}</strong>
                    </div>

                    <p className="td-permission-note">
                        {canDelete
                            ? "You can edit and delete tasks in this project."
                            : "You can edit this task. Only project Owners and Managers can delete tasks."}
                    </p>
                </aside>
            </div>
            <TaskLabelsSection
                projectId={projectId}
                taskId={taskId}
                task={task}
            />
            
            <CommentsSection
                projectId={projectId}
                taskId={taskId}
            />

            <AttachmentsSection
                projectId={projectId}
                taskId={taskId}
            />
        </div>
    );
}

export default TaskDetailsPage;