import api from "../../services/api";

export async function getTaskComments(projectId, taskId) {
  const response = await api.get(
    `/projects/${projectId}/tasks/${taskId}/comments/`
  );

  return response.data;
}

export async function createComment(projectId, taskId, content) {
  const response = await api.post(
    `/projects/${projectId}/tasks/${taskId}/comments/`,
    { content }
  );

  return response.data;
}

export async function updateComment(
  projectId,
  taskId,
  commentId,
  content
) {
  const response = await api.patch(
    `/projects/${projectId}/tasks/${taskId}/comments/${commentId}`,
    { content }
  );

  return response.data;
}

export async function deleteComment(
  projectId,
  taskId,
  commentId
) {
  await api.delete(
    `/projects/${projectId}/tasks/${taskId}/comments/${commentId}`
  );
}