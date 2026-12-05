
import api from "../../services/api";

export async function updateProfile(profileData) {
  const response = await api.patch("/users/me", profileData);
  return response.data;
}
