
import api from "../../services/api";

export async function updateProfile(profileData) {
  const response = await api.patch("/users/me", profileData);
  return response.data;
}

export async function uploadAvatar(file) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api.post("/users/me/avatar", formData);
  return response.data;
}

export async function removeAvatar() {
  const response = await api.delete("/users/me/avatar");
  return response.data;
}

export function getAvatarUrl(avatarUrl) {
  if (!avatarUrl) return null;

  return new URL(avatarUrl, api.defaults.baseURL).toString();
}
