
import { useState } from "react";
import {
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import {
    Plus,
    Tag,
    Trash2,
    LoaderCircle,
    Pencil,
    Check,
    X,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import {
    createProjectLabel,
    updateProjectLabel,
    deleteProjectLabel,
    getProjectLabels,
} from "./labelApi";

import "./labels.css";

const COLORS = [
    "#6366F1",
    "#0EA5E9",
    "#10B981",
    "#F59E0B",
    "#EF4444",
    "#A855F7",
    "#EC4899",
    "#64748B",
];

function getErrorMessage(error) {
    const detail = error?.response?.data?.detail;
    return typeof detail === "string"
        ? detail
        : "Something went wrong. Please try again.";
}

export default function ProjectLabelsPanel({ projectId, members }) {
    const queryClient = useQueryClient();
    const { user } = useAuth();

    const [name, setName] = useState("");
    const [color, setColor] = useState(COLORS[0]);
    const [error, setError] = useState("");

    const [editingLabelId, setEditingLabelId] = useState(null);
    const [editName, setEditName] = useState("");
    const [editColor, setEditColor] = useState(COLORS[0]);

    const membership = members.find(
        (member) => member.user_id === user?.id
    );

    const canManage =
        membership?.role === "OWNER" ||
        membership?.role === "MANAGER";

    const labelsQuery = useQuery({
        queryKey: ["project-labels", projectId],
        queryFn: () => getProjectLabels(projectId),
        enabled: Boolean(projectId),
    });

    const labels = labelsQuery.data ?? [];

    function refreshLabels() {
        queryClient.invalidateQueries({
            queryKey: ["project-labels", projectId],
        });
        queryClient.invalidateQueries({
            queryKey: ["project-tasks", projectId],
        });
        queryClient.invalidateQueries({
            queryKey: ["task"],
        });
    }

    const createMutation = useMutation({
        mutationFn: () =>
            createProjectLabel(projectId, {
                name: name.trim(),
                color,
            }),
        onSuccess: () => {
            refreshLabels();
            setName("");
            setError("");
        },
        onError: (err) => setError(getErrorMessage(err)),
    });

    const updateMutation = useMutation({
        mutationFn: ({ labelId, data }) =>
            updateProjectLabel(projectId, labelId, data),
        onSuccess: () => {
            refreshLabels();
            setEditingLabelId(null);
            setError("");
        },
        onError: (err) => setError(getErrorMessage(err)),
    });

    const deleteMutation = useMutation({
        mutationFn: (labelId) =>
            deleteProjectLabel(projectId, labelId),
        onSuccess: () => {
            refreshLabels();
            setError("");
        },
        onError: (err) => setError(getErrorMessage(err)),
    });

    function handleCreate(event) {
        event.preventDefault();
        setError("");

        if (name.trim().length < 2) {
            setError("Label name must contain at least 2 characters.");
            return;
        }

        if (name.trim().length > 50) {
            setError("Label name cannot exceed 50 characters.");
            return;
        }

        createMutation.mutate();
    }

    function startEditing(label) {
        setEditingLabelId(label.id);
        setEditName(label.name);
        setEditColor(label.color || COLORS[0]);
        setError("");
    }

    function cancelEditing() {
        setEditingLabelId(null);
        setEditName("");
        setEditColor(COLORS[0]);
        setError("");
    }

    function handleUpdate(event, label) {
        event.preventDefault();
        setError("");

        const trimmedName = editName.trim();

        if (trimmedName.length < 2) {
            setError("Label name must contain at least 2 characters.");
            return;
        }

        if (trimmedName.length > 50) {
            setError("Label name cannot exceed 50 characters.");
            return;
        }

        if (
            trimmedName === label.name &&
            editColor === (label.color || COLORS[0])
        ) {
            cancelEditing();
            return;
        }

        updateMutation.mutate({
            labelId: label.id,
            data: {
                name: trimmedName,
                color: editColor,
            },
        });
    }

    function handleDelete(label) {
        const confirmed = window.confirm(
            `Delete the "${label.name}" label? It will also be removed from tasks.`
        );

        if (confirmed) {
            setError("");
            deleteMutation.mutate(label.id);
        }
    }

    return (
        <section className="labels-panel">
            <div className="labels-panel-heading">
                <div className="labels-panel-title">
                    <div className="labels-heading-icon">
                        <Tag size={17} />
                    </div>
                    <div>
                        <h2>Project labels</h2>
                        <p>Organise tasks with reusable labels.</p>
                    </div>
                </div>

                <span className="labels-count">
                    {labels.length} {labels.length === 1 ? "label" : "labels"}
                </span>
            </div>

            {canManage && (
                <form className="labels-create-form" onSubmit={handleCreate}>
                    <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Create a label..."
                        maxLength={50}
                        aria-label="New label name"
                    />

                    <div className="labels-color-options">
                        {COLORS.map((item) => (
                            <button
                                key={item}
                                type="button"
                                className={`labels-color-option ${color === item ? "selected" : ""
                                    }`}
                                style={{ "--label-color": item }}
                                onClick={() => setColor(item)}
                                aria-label={`Choose ${item}`}
                                aria-pressed={color === item}
                            />
                        ))}
                    </div>

                    <button
                        type="submit"
                        className="button button-primary"
                        disabled={createMutation.isPending || !name.trim()}
                    >
                        {createMutation.isPending ? (
                            <LoaderCircle size={15} className="labels-spin" />
                        ) : (
                            <Plus size={15} />
                        )}
                        Create
                    </button>
                </form>
            )}

            {error && (
                <p className="labels-error" role="alert">
                    {error}
                </p>
            )}

            {labelsQuery.isLoading ? (
                <p className="labels-muted">Loading labels...</p>
            ) : labelsQuery.isError ? (
                <p className="labels-error">
                    Could not load project labels.
                    <button
                        type="button"
                        onClick={() => labelsQuery.refetch()}
                    >
                        Retry
                    </button>
                </p>
            ) : labels.length === 0 ? (
                <p className="labels-empty">
                    {canManage
                        ? "No labels yet. Create your first label above."
                        : "No labels yet."}
                </p>
            ) : (
                <div className="project-label-list">
                    {labels.map((label) => {
                        const isEditing = editingLabelId === label.id;

                        if (isEditing) {
                            return (
                                <form
                                    className="project-label-edit-form"
                                    key={label.id}
                                    onSubmit={(event) => handleUpdate(event, label)}
                                >
                                    <input
                                        value={editName}
                                        onChange={(event) => setEditName(event.target.value)}
                                        maxLength={50}
                                        aria-label="Edit label name"
                                        autoFocus
                                    />

                                    <div className="labels-color-options">
                                        {COLORS.map((item) => (
                                            <button
                                                key={item}
                                                type="button"
                                                className={`labels-color-option ${editColor === item ? "selected" : ""
                                                    }`}
                                                style={{ "--label-color": item }}
                                                onClick={() => setEditColor(item)}
                                                aria-label={`Choose ${item}`}
                                                aria-pressed={editColor === item}
                                            />
                                        ))}
                                    </div>

                                    <button
                                        type="submit"
                                        className="label-action-button label-save-button"
                                        disabled={updateMutation.isPending}
                                        aria-label="Save label changes"
                                        title="Save changes"
                                    >
                                        {updateMutation.isPending ? (
                                            <LoaderCircle size={15} className="labels-spin" />
                                        ) : (
                                            <Check size={15} />
                                        )}
                                    </button>

                                    <button
                                        type="button"
                                        className="label-action-button"
                                        onClick={cancelEditing}
                                        disabled={updateMutation.isPending}
                                        aria-label="Cancel editing"
                                        title="Cancel"
                                    >
                                        <X size={15} />
                                    </button>
                                </form>
                            );
                        }

                        return (
                            <div className="project-label-item" key={label.id}>
                                <span
                                    className="label-pill"
                                    style={{
                                        "--label-color": label.color || "#64748B",
                                    }}
                                >
                                    {label.name}
                                </span>

                                {canManage && (
                                    <>
                                        <button
                                            type="button"
                                            className="label-action-button"
                                            onClick={() => startEditing(label)}
                                            aria-label={`Edit ${label.name}`}
                                            title="Edit label"
                                            disabled={
                                                updateMutation.isPending ||
                                                deleteMutation.isPending
                                            }
                                        >
                                            <Pencil size={13} />
                                        </button>

                                        <button
                                            type="button"
                                            className="label-delete-button"
                                            onClick={() => handleDelete(label)}
                                            disabled={deleteMutation.isPending}
                                            aria-label={`Delete ${label.name}`}
                                            title="Delete label"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
