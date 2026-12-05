
import api from "../../services/api";

export async function getProjectLabels(projectId) {
  const response = await api.get(`/projects/${projectId}/labels/`);
  return response.data;
}

export async function createProjectLabel(projectId, labelData) {
  const response = await api.post(
    `/projects/${projectId}/labels/`,
    labelData
  );
  return response.data;
}

export async function updateProjectLabel(projectId, labelId, labelData) {
  const response = await api.patch(
    `/projects/${projectId}/labels/${labelId}`,
    labelData
  );
  return response.data;
}

export async function deleteProjectLabel(projectId, labelId) {
  await api.delete(`/projects/${projectId}/labels/${labelId}`);
}

export async function attachLabelToTask(projectId, taskId, labelId) {
  const response = await api.post(
    `/projects/${projectId}/tasks/${taskId}/labels/${labelId}`
  );
  return response.data;
}

export async function removeLabelFromTask(projectId, taskId, labelId) {
  await api.delete(
    `/projects/${projectId}/tasks/${taskId}/labels/${labelId}`
  );
}
