
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  FolderKanban,
  Plus,
  Search,
  X,
  LoaderCircle,
  ArrowUpRight,
  FolderOpen,
  AlertCircle,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import { getProjects, createProject } from "./projectApi";
import "./projects.css";

const projectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Project name must contain at least 3 characters")
    .max(150, "Project name cannot exceed 150 characters"),
  description: z
    .string()
    .trim()
    .optional(),
});

function CreateProjectModal({ onClose, onCreate, isCreating }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  function submitForm(values) {
    onCreate({
      name: values.name,
      description: values.description || null,
    });
  }

  return (
    <div className="project-modal-backdrop" onMouseDown={onClose}>
      <div
        className="project-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-project-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="project-modal-header">
          <div>
            <h2 id="create-project-title">Create a project</h2>
            <p>Give your team a space to organize its work.</p>
          </div>

          <button
            type="button"
            className="project-icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit(submitForm)}>
          <div className="project-form-field">
            <label htmlFor="project-name">Project name</label>
            <input
              id="project-name"
              type="text"
              placeholder="e.g. Website redesign"
              autoFocus
              {...register("name")}
            />
            {errors.name && (
              <span className="project-field-error">
                {errors.name.message}
              </span>
            )}
          </div>

          <div className="project-form-field">
            <label htmlFor="project-description">
              Description <span>(optional)</span>
            </label>
            <textarea
              id="project-description"
              rows={4}
              placeholder="What is this project about?"
              {...register("description")}
            />
            {errors.description && (
              <span className="project-field-error">
                {errors.description.message}
              </span>
            )}
          </div>

          <div className="project-modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isCreating}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isCreating}
            >
              {isCreating ? (
                <>
                  <LoaderCircle size={16} className="project-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus size={17} />
                  Create project
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProjectsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const navigate = useNavigate();

  const queryClient = useQueryClient();

  const {
    data: projects = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["projects"],
    queryFn: getProjects,
  });

  const createMutation = useMutation({
    mutationFn: createProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setIsModalOpen(false);
    },
  });

  const filteredProjects = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return projects;
    }

    return projects.filter((project) => {
      const name = project.name?.toLowerCase() || "";
      const description = project.description?.toLowerCase() || "";

      return (
        name.includes(normalizedSearch) ||
        description.includes(normalizedSearch)
      );
    });
  }, [projects, searchTerm]);

  function handleCreateProject(projectData) {
    createMutation.mutate(projectData);
  }

  return (
    <div className="projects-page">
      <div className="projects-page-header">
        <div>
          <div className="projects-eyebrow">WORKSPACE</div>
          <h1>Projects</h1>
          <p>Organize your work and keep everything moving forward.</p>
        </div>

        <button
          className="btn btn-primary"
          onClick={() => {
            createMutation.reset();
            setIsModalOpen(true);
          }}
        >
          <Plus size={18} />
          New project
        </button>
      </div>

      <div className="projects-toolbar">
        <div className="projects-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search projects..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>

        <span className="projects-count">
          {projects.length} {projects.length === 1 ? "project" : "projects"}
        </span>
      </div>

      {createMutation.isError && (
        <div className="projects-alert">
          <AlertCircle size={17} />
          {createMutation.error?.response?.data?.detail ||
            "Unable to create the project. Please try again."}
        </div>
      )}

      {isLoading && (
        <div className="projects-state">
          <LoaderCircle size={28} className="project-spin" />
          <p>Loading your projects...</p>
        </div>
      )}

      {isError && !isLoading && (
        <div className="projects-state projects-error-state">
          <AlertCircle size={30} />
          <h3>Couldn't load projects</h3>
          <p>
            {error?.response?.data?.detail ||
              "Something went wrong while fetching your projects."}
          </p>
          <button className="btn btn-secondary" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      )}

      {!isLoading && !isError && filteredProjects.length === 0 && (
        <div className="projects-state projects-empty-state">
          <div className="projects-empty-icon">
            {searchTerm ? (
              <Search size={27} />
            ) : (
              <FolderOpen size={29} />
            )}
          </div>

          <h3>
            {searchTerm ? "No matching projects" : "No projects yet"}
          </h3>

          <p>
            {searchTerm
              ? "Try another search term."
              : "Create your first project and start organizing your work."}
          </p>

          {!searchTerm && (
            <button
              className="btn btn-primary"
              onClick={() => setIsModalOpen(true)}
            >
              <Plus size={17} />
              Create your first project
            </button>
          )}
        </div>
      )}

      {!isLoading && !isError && filteredProjects.length > 0 && (
        <div className="projects-grid">
          {filteredProjects.map((project) => (
            
            <article className="project-card " key={project.id}>
              <div className="project-card-top">
                <div className="project-card-icon">
                  <FolderKanban size={21} />
                </div>

                <span className="project-card-id">
                  PROJECT #{project.id}
                </span>
              </div>

              <h3>{project.name}</h3>

              <p className="project-card-description">
                {project.description || "No description added yet."}
              </p>

              <div className="project-card-footer">
                <span>
                  Created{" "}
                  {project.created_at
                    ? new Date(project.created_at).toLocaleDateString()
                    : "recently"}
                </span>

                <button
                  type="button"
                  className="project-open-button"
                  aria-label={`Open ${project.name}`}
                  onClick={() => navigate(`/projects/${project.id}`)}
                >
                  <ArrowUpRight size={17} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {isModalOpen && (
        <CreateProjectModal
          onClose={() => setIsModalOpen(false)}
          onCreate={handleCreateProject}
          isCreating={createMutation.isPending}
        />
      )}
    </div>
  );
}

export default ProjectsPage;
