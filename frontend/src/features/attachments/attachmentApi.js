import api from "../../services/api";

export async function getTaskAttachments(projectId, taskId) {
  const response = await api.get(
    `/projects/${projectId}/tasks/${taskId}/attachments/`
  );

  return response.data;
}

export async function uploadTaskAttachment(projectId, taskId, file) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api.post(
    `/projects/${projectId}/tasks/${taskId}/attachments/`,
    formData
  );

  return response.data;
}

export async function downloadTaskAttachment(
  projectId,
  taskId,
  attachmentId
) {
  const response = await api.get(
    `/projects/${projectId}/tasks/${taskId}/attachments/${attachmentId}/download`,
    { responseType: "blob" }
  );

  return response.data;
}

export async function deleteTaskAttachment(
  projectId,
  taskId,
  attachmentId
) {
  await api.delete(
    `/projects/${projectId}/tasks/${taskId}/attachments/${attachmentId}`
  );
}