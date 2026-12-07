import { useState } from "react";
import {
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import {
    MessageSquare,
    Send,
    Pencil,
    Trash2,
    X,
    Check,
    LoaderCircle,
    CircleAlert,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { getAvatarUrl } from "../auth/profileApi";
import {
    getTaskComments,
    createComment,
    updateComment,
    deleteComment,
} from "./commentApi";

import "./comments.css";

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

function getInitials(firstName, lastName) {
    return `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`
        .toUpperCase();
}

function formatCommentDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

function CommentAvatar({ author, authorName, className = "comment-avatar" }) {
    const [imageFailed, setImageFailed] = useState(false);

    const avatarUrl = getAvatarUrl(author?.avatar_url);

    return (
        <div className={className}>
            {avatarUrl && !imageFailed ? (
                <img
                    src={avatarUrl}
                    alt={authorName}
                    onError={() => setImageFailed(true)}
                />
            ) : (
                getInitials(author?.first_name, author?.last_name)
            )}
        </div>
    );
}

function CommentsSection({ projectId, taskId }) {
    const { user } = useAuth();
    const queryClient = useQueryClient();

    const [newComment, setNewComment] = useState("");
    const [editingCommentId, setEditingCommentId] = useState(null);
    const [editingContent, setEditingContent] = useState("");
    const [pageError, setPageError] = useState("");

    const commentsQuery = useQuery({
        queryKey: ["task-comments", projectId, taskId],
        queryFn: () => getTaskComments(projectId, taskId),
        enabled: Boolean(projectId && taskId),
    });

    const comments = commentsQuery.data ?? [];

    function refreshComments() {
        queryClient.invalidateQueries({
            queryKey: ["task-comments", projectId, taskId],
        });
    }

    const createMutation = useMutation({
        mutationFn: (content) =>
            createComment(projectId, taskId, content),

        onSuccess: () => {
            setNewComment("");
            setPageError("");
            refreshComments();
        },

        onError: (error) => {
            setPageError(
                getErrorMessage(error, "Could not add your comment.")
            );
        },
    });

    const updateMutation = useMutation({
        mutationFn: ({ commentId, content }) =>
            updateComment(projectId, taskId, commentId, content),

        onSuccess: () => {
            setEditingCommentId(null);
            setEditingContent("");
            setPageError("");
            refreshComments();
        },

        onError: (error) => {
            setPageError(
                getErrorMessage(error, "Could not update this comment.")
            );
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (commentId) =>
            deleteComment(projectId, taskId, commentId),

        onSuccess: () => {
            setPageError("");
            refreshComments();
        },

        onError: (error) => {
            setPageError(
                getErrorMessage(error, "Could not delete this comment.")
            );
        },
    });

    function handleCreateComment(event) {
        event.preventDefault();

        const content = newComment.trim();

        if (!content) return;

        setPageError("");
        createMutation.mutate(content);
    }

    function startEditing(comment) {
        setEditingCommentId(comment.id);
        setEditingContent(comment.content);
        setPageError("");
    }

    function cancelEditing() {
        setEditingCommentId(null);
        setEditingContent("");
    }

    function handleUpdateComment(commentId) {
        const content = editingContent.trim();

        if (!content) {
            setPageError("Comment cannot be empty.");
            return;
        }

        setPageError("");
        updateMutation.mutate({ commentId, content });
    }

    function handleDeleteComment(comment) {
        const confirmed = window.confirm(
            "Delete this comment? This action cannot be undone."
        );

        if (confirmed) {
            setPageError("");
            deleteMutation.mutate(comment.id);
        }
    }

    return (
        <section className="comments-card">
            <div className="comments-heading">
                <div className="comments-heading-icon">
                    <MessageSquare size={19} />
                </div>

                <div>
                    <h2>Comments</h2>
                    <p>
                        Discuss updates and share information about this task.
                    </p>
                </div>

                <span className="comments-count">
                    {comments.length}
                </span>
            </div>

            <form
                className="comment-compose"
                onSubmit={handleCreateComment}
            >
                <CommentAvatar
                    author={user}
                    authorName={`${user?.first_name || ""} ${user?.last_name || ""}`}
                    // className="comment-compose-avatar"
                />

                <div className="comment-compose-content">
                    <textarea
                        value={newComment}
                        onChange={(event) => setNewComment(event.target.value)}
                        placeholder="Write a comment..."
                        rows={3}
                        maxLength={5000}
                        disabled={createMutation.isPending}
                    />

                    <div className="comment-compose-footer">
                        <span>{newComment.length}/5000</span>

                        <button
                            type="submit"
                            className="button button-primary"
                            disabled={
                                !newComment.trim() || createMutation.isPending
                            }
                        >
                            {createMutation.isPending ? (
                                <LoaderCircle
                                    size={15}
                                    className="comments-spin"
                                />
                            ) : (
                                <Send size={15} />
                            )}
                            Send comment
                        </button>
                    </div>
                </div>
            </form>

            {pageError && (
                <div className="comments-alert" role="alert">
                    <CircleAlert size={16} />
                    {pageError}
                </div>
            )}

            <div className="comments-list">
                {commentsQuery.isLoading && (
                    <div className="comments-state">
                        <LoaderCircle
                            size={23}
                            className="comments-spin"
                        />
                        <span>Loading comments...</span>
                    </div>
                )}

                {commentsQuery.isError && (
                    <div className="comments-state comments-state-error">
                        <CircleAlert size={22} />
                        <span>
                            {getErrorMessage(
                                commentsQuery.error,
                                "Unable to load comments."
                            )}
                        </span>

                        <button
                            type="button"
                            className="button button-secondary"
                            onClick={() => commentsQuery.refetch()}
                        >
                            Try again
                        </button>
                    </div>
                )}

                {!commentsQuery.isLoading &&
                    !commentsQuery.isError &&
                    comments.length === 0 && (
                        <div className="comments-empty">
                            <MessageSquare size={27} />
                            <strong>No comments yet</strong>
                            <span>
                                Start the conversation by adding the first comment.
                            </span>
                        </div>
                    )}

                {!commentsQuery.isLoading &&
                    !commentsQuery.isError &&
                    comments.map((comment) => {
                        const isAuthor = comment.user_id === user?.id;
                        const isEditing = editingCommentId === comment.id;

                        const authorName = [
                            comment.author.first_name,
                            comment.author.last_name,
                        ].filter(Boolean).join(" ");

                        return (
                            <article
                                className="comment-item"
                                key={comment.id}
                            >
                                <CommentAvatar
                                    author={comment.author}
                                    authorName={authorName}
                                />

                                <div className="comment-main">
                                    <div className="comment-topline">
                                        <div className="comment-author-info">
                                            <strong>{authorName}</strong>
                                            <span>
                                                {formatCommentDate(comment.created_at)}
                                            </span>
                                            {comment.updated_at !== comment.created_at && (
                                                <span className="comment-edited">
                                                    Edited
                                                </span>
                                            )}
                                        </div>

                                        {isAuthor && !isEditing && (
                                            <div className="comment-actions">
                                                <button
                                                    type="button"
                                                    title="Edit comment"
                                                    aria-label="Edit comment"
                                                    onClick={() => startEditing(comment)}
                                                >
                                                    <Pencil size={14} />
                                                </button>

                                                <button
                                                    type="button"
                                                    title="Delete comment"
                                                    aria-label="Delete comment"
                                                    className="comment-delete-button"
                                                    onClick={() =>
                                                        handleDeleteComment(comment)
                                                    }
                                                    disabled={deleteMutation.isPending}
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {isEditing ? (
                                        <div className="comment-edit-form">
                                            <textarea
                                                value={editingContent}
                                                onChange={(event) =>
                                                    setEditingContent(event.target.value)
                                                }
                                                rows={3}
                                                maxLength={5000}
                                                autoFocus
                                            />

                                            <div className="comment-edit-actions">
                                                <button
                                                    type="button"
                                                    className="button button-secondary"
                                                    onClick={cancelEditing}
                                                    disabled={updateMutation.isPending}
                                                >
                                                    <X size={14} />
                                                    Cancel
                                                </button>

                                                <button
                                                    type="button"
                                                    className="button button-primary"
                                                    onClick={() =>
                                                        handleUpdateComment(comment.id)
                                                    }
                                                    disabled={
                                                        !editingContent.trim() ||
                                                        updateMutation.isPending
                                                    }
                                                >
                                                    {updateMutation.isPending ? (
                                                        <LoaderCircle
                                                            size={14}
                                                            className="comments-spin"
                                                        />
                                                    ) : (
                                                        <Check size={14} />
                                                    )}
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <p className="comment-content">
                                            {comment.content}
                                        </p>
                                    )}
                                </div>
                            </article>
                        );
                    })}
            </div>
        </section>
    );
}

export default CommentsSection;