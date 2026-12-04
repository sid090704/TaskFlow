import { useRef, useState } from "react";
import {
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import {
    AlertCircle,
    Download,
    File,
    FileImage,
    FileText,
    LoaderCircle,
    Paperclip,
    Trash2,
    Upload,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { getTaskMembers } from "../tasks/taskApi";
import {
    deleteTaskAttachment,
    downloadTaskAttachment,
    getTaskAttachments,
    uploadTaskAttachment,
} from "./attachmentApi";

import "./attachments.css";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_EXTENSIONS = [
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".txt",
    ".docx",
    ".xlsx",
];

function getErrorMessage(error, fallback) {
    const detail = error?.response?.data?.detail;

    if (typeof detail === "string") return detail;

    if (Array.isArray(detail)) {
        return detail.map((item) => item.msg).join(", ");
    }

    return fallback;
}

function formatFileSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(value) {
    return new Date(value).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function getFileIcon(filename) {
    const extension = filename.split(".").pop()?.toLowerCase();

    if (["png", "jpg", "jpeg"].includes(extension)) {
        return FileImage;
    }

    if (["pdf", "docx", "txt", "xlsx"].includes(extension)) {
        return FileText;
    }

    return File;
}

function AttachmentsSection({ projectId, taskId }) {
    const { user } = useAuth();
    const queryClient = useQueryClient();
    const fileInputRef = useRef(null);

    const [selectedFile, setSelectedFile] = useState(null);
    const [uploadError, setUploadError] = useState("");
    const [actionError, setActionError] = useState("");
    const [downloadingId, setDownloadingId] = useState(null);

    const attachmentsQuery = useQuery({
        queryKey: ["task-attachments", projectId, taskId],
        queryFn: () => getTaskAttachments(projectId, taskId),
        enabled: Boolean(projectId && taskId),
    });

    const membersQuery = useQuery({
        queryKey: ["project-members", projectId],
        queryFn: () => getTaskMembers(projectId),
        enabled: Boolean(projectId),
    });

    const attachments = attachmentsQuery.data ?? [];
    const members = membersQuery.data ?? [];

    const currentMembership = members.find(
        (member) => member.user_id === user?.id
    );

    const isProjectManager =
        currentMembership?.role === "OWNER" ||
        currentMembership?.role === "MANAGER";

    const uploadMutation = useMutation({
        mutationFn: (file) =>
            uploadTaskAttachment(projectId, taskId, file),

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ["task-attachments", projectId, taskId],
            });

            setSelectedFile(null);
            setUploadError("");

            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        },

        onError: (error) => {
            setUploadError(
                getErrorMessage(error, "Could not upload this file.")
            );
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (attachmentId) =>
            deleteTaskAttachment(projectId, taskId, attachmentId),

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ["task-attachments", projectId, taskId],
            });

            setActionError("");
        },

        onError: (error) => {
            setActionError(
                getErrorMessage(error, "Could not delete this attachment.")
            );
        },
    });

    function handleFileSelection(event) {
        const file = event.target.files?.[0];

        setUploadError("");
        setSelectedFile(null);

        if (!file) return;

        const extension = `.${file.name.split(".").pop()?.toLowerCase()}`;

        if (!ALLOWED_EXTENSIONS.includes(extension)) {
            setUploadError(
                "Unsupported file type. Allowed: PDF, PNG, JPG, TXT, DOCX and XLSX."
            );
            event.target.value = "";
            return;
        }

        if (file.size === 0) {
            setUploadError("Empty files cannot be uploaded.");
            event.target.value = "";
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            setUploadError("File size cannot exceed 10 MB.");
            event.target.value = "";
            return;
        }

        setSelectedFile(file);
    }

    function handleUpload() {
        if (!selectedFile || uploadMutation.isPending) return;

        setUploadError("");
        uploadMutation.mutate(selectedFile);
    }

    async function handleDownload(attachment) {
        try {
            setActionError("");
            setDownloadingId(attachment.id);

            const blob = await downloadTaskAttachment(
                projectId,
                taskId,
                attachment.id
            );

            const downloadUrl = URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = downloadUrl;
            link.download = attachment.original_filename;

            document.body.appendChild(link);
            link.click();
            link.remove();

            URL.revokeObjectURL(downloadUrl);
        } catch (error) {
            setActionError(
                getErrorMessage(error, "Could not download this file.")
            );
        } finally {
            setDownloadingId(null);
        }
    }

    function handleDelete(attachment) {
        const confirmed = window.confirm(
            `Delete "${attachment.original_filename}"?`
        );

        if (confirmed) {
            setActionError("");
            deleteMutation.mutate(attachment.id);
        }
    }

    function getUploaderName(userId) {
        const member = members.find(
            (item) => item.user_id === userId
        );

        if (!member) return `Member #${userId}`;

        return `${member.first_name} ${member.last_name}`.trim();
    }

    return (
        <section className="attachments-card">
            <div className="attachments-heading">
                <div className="attachments-heading-icon">
                    <Paperclip size={19} />
                </div>

                <div>
                    <h2>Attachments</h2>
                    <p>Files shared with this task</p>
                </div>

                <span className="attachments-count">
                    {attachments.length}
                </span>
            </div>

            <div className="attachment-upload-area">
                <input
                    ref={fileInputRef}
                    type="file"
                    className="attachment-file-input"
                    accept=".pdf,.png,.jpg,.jpeg,.txt,.docx,.xlsx"
                    onChange={handleFileSelection}
                    disabled={uploadMutation.isPending}
                />

                <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadMutation.isPending}
                >
                    <Paperclip size={16} />
                    Choose file
                </button>

                {selectedFile && (
                    <div className="attachment-selected-file">
                        <File size={15} />
                        <span title={selectedFile.name}>
                            {selectedFile.name}
                        </span>
                        <small>{formatFileSize(selectedFile.size)}</small>
                    </div>
                )}

                <button
                    type="button"
                    className="button button-primary"
                    onClick={handleUpload}
                    disabled={!selectedFile || uploadMutation.isPending}
                >
                    {uploadMutation.isPending ? (
                        <LoaderCircle size={16} className="attachment-spin" />
                    ) : (
                        <Upload size={16} />
                    )}
                    {uploadMutation.isPending ? "Uploading..." : "Upload"}
                </button>
            </div>

            <p className="attachment-hint">
                PDF, PNG, JPG, TXT, DOCX or XLSX. Maximum file size: 10 MB.
            </p>

            {uploadError && (
                <div className="attachment-alert" role="alert">
                    <AlertCircle size={16} />
                    {uploadError}
                </div>
            )}

            {actionError && (
                <div className="attachment-alert" role="alert">
                    <AlertCircle size={16} />
                    {actionError}
                </div>
            )}

            {attachmentsQuery.isLoading ? (
                <div className="attachments-state">
                    <LoaderCircle size={23} className="attachment-spin" />
                    <span>Loading attachments...</span>
                </div>
            ) : attachmentsQuery.isError ? (
                <div className="attachments-state attachments-state-error">
                    <AlertCircle size={22} />
                    <span>
                        {getErrorMessage(
                            attachmentsQuery.error,
                            "Could not load attachments."
                        )}
                    </span>
                    <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => attachmentsQuery.refetch()}
                    >
                        Try again
                    </button>
                </div>
            ) : attachments.length === 0 ? (
                <div className="attachments-empty">
                    <Paperclip size={25} />
                    <strong>No attachments yet</strong>
                    <span>Upload a file to share it with the project team.</span>
                </div>
            ) : (
                <div className="attachments-list">
                    {attachments.map((attachment) => {
                        const Icon = getFileIcon(attachment.original_filename);

                        const canDelete =
                            isProjectManager ||
                            attachment.uploaded_by === user?.id;

                        const isDeleting =
                            deleteMutation.isPending &&
                            deleteMutation.variables === attachment.id;

                        return (
                            <div
                                className="attachment-item"
                                key={attachment.id}
                            >
                                <div className="attachment-file-icon">
                                    <Icon size={19} />
                                </div>

                                <div className="attachment-file-info">
                                    <strong title={attachment.original_filename}>
                                        {attachment.original_filename}
                                    </strong>

                                    <span>
                                        {formatFileSize(attachment.file_size)}
                                        {" · "}
                                        {getUploaderName(attachment.uploaded_by)}
                                        {" · "}
                                        {formatDate(attachment.uploaded_at)}
                                    </span>
                                </div>

                                <div className="attachment-actions">
                                    <button
                                        type="button"
                                        title="Download file"
                                        aria-label={`Download ${attachment.original_filename}`}
                                        onClick={() => handleDownload(attachment)}
                                        disabled={downloadingId === attachment.id}
                                    >
                                        {downloadingId === attachment.id ? (
                                            <LoaderCircle
                                                size={16}
                                                className="attachment-spin"
                                            />
                                        ) : (
                                            <Download size={16} />
                                        )}
                                    </button>

                                    {canDelete && (
                                        <button
                                            type="button"
                                            className="attachment-delete"
                                            title="Delete attachment"
                                            aria-label={`Delete ${attachment.original_filename}`}
                                            onClick={() => handleDelete(attachment)}
                                            disabled={isDeleting}
                                        >
                                            {isDeleting ? (
                                                <LoaderCircle
                                                    size={16}
                                                    className="attachment-spin"
                                                />
                                            ) : (
                                                <Trash2 size={16} />
                                            )}
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}

export default AttachmentsSection;