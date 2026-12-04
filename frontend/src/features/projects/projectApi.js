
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

// Fetch all members of a project.
export async function getProjectMembers(projectId) {
  const response = await api.get(
    `/projects/${projectId}/members`
  );

  return response.data;
}

// Add an existing registered user to a project.
export async function addProjectMember(projectId, memberData) {
  const response = await api.post(
    `/projects/${projectId}/members`,
    memberData
  );

  return response.data;
}

// Change a project member's role.
export async function updateProjectMemberRole(
  projectId,
  userId,
  role
) {
  const response = await api.patch(
    `/projects/${projectId}/members/${userId}`,
    { role }
  );

  return response.data;
}

// Remove a member from a project.
export async function removeProjectMember(projectId, userId) {
  await api.delete(
    `/projects/${projectId}/members/${userId}`
  );
}
