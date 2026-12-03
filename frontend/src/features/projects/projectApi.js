
import api from "../../services/api";

// Fetch all projects belonging to the logged-in user.
export async function getProjects() {
  const response = await api.get("/projects/");
  return response.data;
}

// Create a new project.
export async function createProject(projectData) {
  const response = await api.post("/projects/", projectData);
  return response.data;
}

// Fetch details of a particular project.
export async function getProject(projectId) {
  const response = await api.get(`/projects/${projectId}`);
  return response.data;
}

// Update an existing project.
export async function updateProject(projectId, projectData) {
  const response = await api.patch(
    `/projects/${projectId}`,
    projectData
  );

  return response.data;
}

// Delete a project.
export async function deleteProject(projectId) {
  await api.delete(`/projects/${projectId}`);
}
