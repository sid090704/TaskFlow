
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    ArrowLeft,
    FolderKanban,
    ClipboardList,
    Pencil,
    Trash2,
    Users,
    UserPlus,
    LoaderCircle,
    AlertCircle,
    Shield,
    X,
    Save,
    Mail,
    UserRound,
} from "lucide-react";

import { getAvatarUrl } from "../auth/profileApi";

import { useAuth } from "../auth/AuthContext";
import {
    getProject,
    updateProject,
    deleteProject,
    getProjectMembers,
    addProjectMember,
    updateProjectMemberRole,
    removeProjectMember,
} from "./projectApi";

import "./project-details.css";

const projectSchema = z.object({
    name: z.string().trim()
        .min(3, "Project name must contain at least 3 characters")
        .max(150, "Project name cannot exceed 150 characters"),
    description: z.string().trim().optional(),
});

const memberSchema = z.object({
    email: z.string().trim().email("Enter a valid email address"),
    role: z.enum(["MANAGER", "MEMBER"]),
});

function EditProjectModal({ project, onClose, onSave, isSaving }) {
    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(projectSchema),
        defaultValues: {
            name: project.name,
            description: project.description || "",
        },
    });

    return (
        <div className="pd-modal-backdrop" onMouseDown={onClose}>
            <div
                className="pd-modal"
                role="dialog"
                aria-modal="true"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <div className="pd-modal-header">
                    <div>
                        <h2>Edit project</h2>
                        <p>Update your project's information.</p>
                    </div>
                    <button className="pd-icon-button" onClick={onClose} type="button">
                        <X size={19} />
                    </button>
                </div>

                <form onSubmit={handleSubmit(onSave)}>
                    <div className="pd-field">
                        <label htmlFor="edit-project-name">Project name</label>
                        <input id="edit-project-name" {...register("name")} />
                        {errors.name && (
                            <span className="pd-field-error">{errors.name.message}</span>
                        )}
                    </div>

                    <div className="pd-field">
                        <label htmlFor="edit-project-description">Description</label>
                        <textarea
                            id="edit-project-description"
                            rows={4}
                            {...register("description")}
                        />
                    </div>

                    <div className="pd-modal-actions">
                        <button type="button" className="btn btn-secondary" onClick={onClose}>
                            Cancel
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={isSaving}>
                            {isSaving ? <LoaderCircle size={16} className="pd-spin" /> : <Save size={16} />}
                            Save changes
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function AddMemberModal({ onClose, onAdd, isAdding, error }) {
    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(memberSchema),
        defaultValues: {
            email: "",
            role: "MEMBER",
        },
    });

    return (
        <div className="pd-modal-backdrop" onMouseDown={onClose}>
            <div
                className="pd-modal"
                role="dialog"
                aria-modal="true"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <div className="pd-modal-header">
                    <div>
                        <h2>Add a team member</h2>
                        <p>Add an existing TaskFlow user to this project.</p>
                    </div>
                    <button className="pd-icon-button" onClick={onClose} type="button">
                        <X size={19} />
                    </button>
                </div>

                <form onSubmit={handleSubmit(onAdd)}>
                    <div className="pd-field">
                        <label htmlFor="member-email">Email address</label>
                        <input
                            id="member-email"
                            type="email"
                            placeholder="person@example.com"
                            {...register("email")}
                        />
                        {errors.email && (
                            <span className="pd-field-error">{errors.email.message}</span>
                        )}
                    </div>

                    <div className="pd-field">
                        <label htmlFor="member-role">Project role</label>
                        <select id="member-role" {...register("role")}>
                            <option value="MEMBER">Member</option>
                            <option value="MANAGER">Manager</option>
                        </select>
                        {errors.role && (
                            <span className="pd-field-error">{errors.role.message}</span>
                        )}
                    </div>

                    <p className="pd-form-hint">
                        Only users who have already registered with TaskFlow can be added.
                    </p>

                    {error && (
                        <div className="pd-field-error" role="alert">
                            {error}
                        </div>
                    )}

                    <div className="pd-modal-actions">
                        <button type="button" className="btn btn-secondary" onClick={onClose}>
                            Cancel
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={isAdding}>
                            {isAdding ? (
                                <LoaderCircle size={16} className="pd-spin" />
                            ) : (
                                <UserPlus size={16} />
                            )}
                            Add member
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function getErrorMessage(error, fallback) {
    const detail = error?.response?.data?.detail;
    return typeof detail === "string" ? detail : fallback;
}

function ProjectDetailsPage() {
    const { projectId } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { user } = useAuth();

    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [actionError, setActionError] = useState("");
    const [addMemberError, setAddMemberError] = useState("");

    const projectQuery = useQuery({
        queryKey: ["project", projectId],
        queryFn: () => getProject(projectId),
        enabled: Boolean(projectId),
    });

    const membersQuery = useQuery({
        queryKey: ["project-members", projectId],
        queryFn: () => getProjectMembers(projectId),
        enabled: Boolean(projectId),
    });

    const project = projectQuery.data;
    const members = membersQuery.data || [];

    const currentMembership = members.find(
        (member) => member.user_id === user?.id
    );

    const currentRole = currentMembership?.role;

    const isOwner = currentRole === "OWNER";
    const isManager = currentRole === "MANAGER";
    const canEdit = isOwner || isManager;
    const canAddMember = isOwner || isManager;
    const canDelete = isOwner;

    function refreshProjectData() {
        queryClient.invalidateQueries({ queryKey: ["project", projectId] });
        queryClient.invalidateQueries({ queryKey: ["project-members", projectId] });
        queryClient.invalidateQueries({ queryKey: ["projects"] });
    }

    const editMutation = useMutation({
        mutationFn: (values) => updateProject(projectId, {
            name: values.name,
            description: values.description || null,
        }),
        onSuccess: () => {
            setIsEditOpen(false);
            setActionError("");
            refreshProjectData();
        },
        onError: (error) => {
            setActionError(getErrorMessage(error, "Could not update the project."));
        },
    });

    const deleteMutation = useMutation({
        mutationFn: () => deleteProject(projectId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["projects"] });
            navigate("/projects", { replace: true });
        },
        onError: (error) => {
            setActionError(getErrorMessage(error, "Could not delete the project."));
        },
    });

    const addMemberMutation = useMutation({
        mutationFn: (values) => addProjectMember(projectId, values),
        onSuccess: () => {
            setIsAddOpen(false);
            setAddMemberError("");
            queryClient.invalidateQueries({
                queryKey: ["project-members", projectId],
            });
        },
        onError: (error) => {
            setAddMemberError(getErrorMessage(error, "Could not add this member."));
        },
    });

    const roleMutation = useMutation({
        mutationFn: ({ userId, role }) =>
            updateProjectMemberRole(projectId, userId, role),
        onSuccess: () => {
            setActionError("");
            queryClient.invalidateQueries({
                queryKey: ["project-members", projectId],
            });
        },
        onError: (error) => {
            setActionError(getErrorMessage(error, "Could not update the member role."));
        },
    });

    const removeMemberMutation = useMutation({
        mutationFn: (userId) => removeProjectMember(projectId, userId),
        onSuccess: () => {
            setActionError("");
            queryClient.invalidateQueries({
                queryKey: ["project-members", projectId],
            });
        },
        onError: (error) => {
            setActionError(getErrorMessage(error, "Could not remove this member."));
        },
    });

    function confirmDeleteProject() {
        const confirmed = window.confirm(
            `Delete "${project.name}"? This action cannot be undone.`
        );

        if (confirmed) {
            deleteMutation.mutate();
        }
    }

    function confirmRemoveMember(member) {
        const confirmed = window.confirm(
            `Remove ${member.first_name} ${member.last_name} from this project?`
        );

        if (confirmed) {
            removeMemberMutation.mutate(member.user_id);
        }
    }

    function handleAddMember(values) {
        setAddMemberError("");
        addMemberMutation.mutate(values);
    }

    if (projectQuery.isLoading || membersQuery.isLoading) {
        return (
            <div className="pd-state">
                <LoaderCircle size={30} className="pd-spin" />
                <p>Loading project details...</p>
            </div>
        );
    }

    if (projectQuery.isError || membersQuery.isError) {
        return (
            <div className="pd-state pd-error-state">
                <AlertCircle size={30} />
                <h2>Unable to load project</h2>
                <p>
                    {getErrorMessage(
                        projectQuery.error || membersQuery.error,
                        "You may not have access to this project, or it may no longer exist."
                    )}
                </p>
                <Link to="/projects" className="btn btn-secondary">
                    <ArrowLeft size={16} />
                    Back to projects
                </Link>
            </div>
        );
    }

    return (
        <div className="project-details-page">
            <Link to="/projects" className="pd-back-link">
                <ArrowLeft size={17} />
                Back to projects
            </Link>

            <section className="pd-heading">
                <div className="pd-heading-main">
                    <div className="pd-project-icon">
                        <FolderKanban size={25} />
                    </div>

                    <div className="pd-heading-copy">
                        <div className="projects-eyebrow">PROJECT WORKSPACE</div>
                        <h1>{project.name}</h1>
                        <p>{project.description || "No project description has been added."}</p>
                    </div>
                </div>

                <div className="pd-heading-actions">
                    <Link
                        to={`/projects/${projectId}/tasks`}
                        className="btn btn-primary"
                    >
                        <ClipboardList size={16} />
                        Task board
                    </Link>
                    {canEdit && (
                        <button
                            className="btn btn-secondary"
                            onClick={() => {
                                setActionError("");
                                setIsEditOpen(true);
                            }}
                        >
                            <Pencil size={16} />
                            Edit project
                        </button>
                    )}

                    {canDelete && (
                        <button
                            className="btn btn-danger"
                            onClick={confirmDeleteProject}
                            disabled={deleteMutation.isPending}
                        >
                            {deleteMutation.isPending ? (
                                <LoaderCircle size={16} className="pd-spin" />
                            ) : (
                                <Trash2 size={16} />
                            )}
                            Delete
                        </button>
                    )}
                </div>
            </section>

            {actionError && (
                <div className="pd-alert">
                    <AlertCircle size={17} />
                    {actionError}
                </div>
            )}

            <section className="pd-info-grid">
                <div className="pd-info-card">
                    <span>Project ID</span>
                    <strong>#{project.id}</strong>
                </div>
                <div className="pd-info-card">
                    <span>Created</span>
                    <strong>
                        {project.created_at
                            ? new Date(project.created_at).toLocaleDateString()
                            : "—"}
                    </strong>
                </div>
                <div className="pd-info-card">
                    <span>Your role</span>
                    <strong className="pd-role-value">{currentRole || "Member"}</strong>
                </div>
            </section>

            <section className="pd-members-section">
                <div className="pd-section-header">
                    <div>
                        <div className="pd-section-title">
                            <Users size={19} />
                            <h2>Team members</h2>
                            <span className="pd-member-count">{members.length}</span>
                        </div>
                        <p>People who have access to this project.</p>
                    </div>

                    {canAddMember && (
                        <button
                            className="btn btn-primary"
                            onClick={() => {
                                setActionError("");
                                setAddMemberError("");
                                setIsAddOpen(true);
                            }}
                        >
                            <UserPlus size={17} />
                            Add member
                        </button>
                    )}
                </div>

                <div className="pd-members-card">
                    {members.map((member) => {
                        const isTargetOwner = member.role === "OWNER";
                        const canManageTarget =
                            isOwner && !isTargetOwner;
                        const canRemoveTarget =
                            !isTargetOwner &&
                            (isOwner || (isManager && member.role === "MEMBER"));

                        const fullName =
                            `${member.first_name} ${member.last_name}`.trim();

                        return (
                            <div className="pd-member-row" key={member.id}>
                                <div className="pd-member-avatar">
                                    {member.avatar_url ? (
                                        <img
                                            src={getAvatarUrl(member.avatar_url)}
                                            alt={fullName}
                                        />
                                    ) : (
                                        <>
                                            {member.first_name?.charAt(0).toUpperCase()}
                                            {member.last_name?.charAt(0).toUpperCase()}
                                        </>
                                    )}
                                </div>

                                <div className="pd-member-identity">
                                    <strong>{fullName}</strong>
                                    <span>
                                        <Mail size={13} />
                                        {member.email}
                                    </span>
                                </div>

                                <div className="pd-member-role">
                                    {canManageTarget ? (
                                        <select
                                            aria-label={`Change role for ${fullName}`}
                                            value={member.role}
                                            disabled={roleMutation.isPending}
                                            onChange={(event) => {
                                                roleMutation.mutate({
                                                    userId: member.user_id,
                                                    role: event.target.value,
                                                });
                                            }}
                                        >
                                            <option value="MANAGER">Manager</option>
                                            <option value="MEMBER">Member</option>
                                        </select>
                                    ) : (
                                        <span className={`pd-role-badge pd-role-${member.role.toLowerCase()}`}>
                                            {member.role === "OWNER" && <Shield size={13} />}
                                            {member.role}
                                        </span>
                                    )}
                                </div>

                                {canRemoveTarget && (
                                    <button
                                        className="pd-remove-button"
                                        title={`Remove ${fullName}`}
                                        aria-label={`Remove ${fullName}`}
                                        disabled={removeMemberMutation.isPending}
                                        onClick={() => confirmRemoveMember(member)}
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                )}
                            </div>
                        );
                    })}

                    {members.length === 0 && (
                        <div className="pd-empty-members">
                            <UserRound size={27} />
                            <p>No team members found.</p>
                        </div>
                    )}
                </div>
            </section>

            {isEditOpen && (
                <EditProjectModal
                    project={project}
                    onClose={() => setIsEditOpen(false)}
                    onSave={(values) => editMutation.mutate(values)}
                    isSaving={editMutation.isPending}
                />
            )}

            {isAddOpen && (
                <AddMemberModal
                    onClose={() => setIsAddOpen(false)}
                    onAdd={handleAddMember}
                    isAdding={addMemberMutation.isPending}
                    error={addMemberError}
                />
            )}
        </div>
    );
}

export default ProjectDetailsPage;
