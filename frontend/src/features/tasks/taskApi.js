
import api from "../../services/api";

export async function getProjectTasks(projectId, filters = {}) {
  const response = await api.get(
    `/projects/${projectId}/tasks`,
    {
      params: {
        page: 1,
        limit: 100,
        sort_by: "created_at",
        sort_order: "desc",
        ...filters,
      },
    }
  );

  return response.data;
}

export async function getTaskMembers(projectId) {
  const response = await api.get(
    `/projects/${projectId}/members`
  );

  return response.data;
}

export async function getTaskDetails(projectId, taskId) {
  const response = await api.get(
    `/projects/${projectId}/tasks/${taskId}`
  );

  return response.data;
}

export async function createTask(projectId, taskData) {
  const response = await api.post(
    `/projects/${projectId}/tasks`,
    taskData
  );

  return response.data;
}

export async function updateTask(projectId, taskId, taskData) {
  const response = await api.patch(
    `/projects/${projectId}/tasks/${taskId}`,
    taskData
  );

  return response.data;
}

export async function deleteTask(projectId, taskId) {
  await api.delete(
    `/projects/${projectId}/tasks/${taskId}`
  );
}
