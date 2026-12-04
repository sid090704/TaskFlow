import {
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import { Tag } from "lucide-react";

import {
    attachLabelToTask,
    getProjectLabels,
    removeLabelFromTask,
} from "./labelApi";

import "./labels.css";

export default function TaskLabelsSection({
    projectId,
    taskId,
    task,
}) {
    const queryClient = useQueryClient();

    const labelsQuery = useQuery({
        queryKey: ["project-labels", projectId],
        queryFn: () => getProjectLabels(projectId),
        enabled: Boolean(projectId),
    });

    const assignedLabels = task.labels ?? [];
    const assignedIds = new Set(
        assignedLabels.map((label) => label.id)
    );

    const mutation = useMutation({
        mutationFn: ({ labelId, attached }) =>
            attached
                ? removeLabelFromTask(projectId, taskId, labelId)
                : attachLabelToTask(projectId, taskId, labelId),

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ["task", projectId, taskId],
            });

            queryClient.invalidateQueries({
                queryKey: ["project-tasks", projectId],
            });
        },
    });

    const labels = labelsQuery.data ?? [];

    return (
        <section className="task-labels-section">
            <div className="task-labels-heading">
                <Tag size={17} />
                <div>
                    <h3>Labels</h3>
                    <p>Choose labels that describe this task.</p>
                </div>
            </div>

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
                    No project labels exist yet. Create some from the task board.
                </p>
            ) : (
                <div className="task-label-options">
                    {labels.map((label) => {
                        const attached = assignedIds.has(label.id);

                        return (
                            <label
                                key={label.id}
                                className={`task-label-option ${attached ? "is-attached" : ""
                                    }`}
                            >
                                <input
                                    type="checkbox"
                                    checked={attached}
                                    disabled={mutation.isPending}
                                    onChange={() =>
                                        mutation.mutate({
                                            labelId: label.id,
                                            attached,
                                        })
                                    }
                                />

                                <span
                                    className="label-pill"
                                    style={{
                                        "--label-color": label.color || "#64748B",
                                    }}
                                >
                                    {label.name}
                                </span>
                            </label>
                        );
                    })}
                </div>
            )}

            {mutation.isError && (
                <p className="labels-error">
                    {mutation.error?.response?.data?.detail ||
                        "Could not update task labels."}
                </p>
            )}
        </section>
    );
}