import api from "../../services/api";

export async function getNotifications(unreadOnly = false) {
  const response = await api.get("/notifications/", {
    params: unreadOnly ? { unread_only: true } : {},
  });

  return response.data;
}

export async function markNotificationRead(notificationId) {
  const response = await api.patch(
    `/notifications/${notificationId}/read`
  );

  return response.data;
}

export async function markAllNotificationsRead() {
  const response = await api.patch("/notifications/read-all");

  return response.data;
}