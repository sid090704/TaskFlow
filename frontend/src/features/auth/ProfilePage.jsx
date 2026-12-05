
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  UserRound,
  Mail,
  Save,
  CheckCircle2,
  AlertCircle,
  Camera,
  Trash2,
  X,
  Upload,
} from "lucide-react";

import { useAuth } from "./AuthContext";
import {
  updateProfile,
  uploadAvatar,
  removeAvatar,
  getAvatarUrl,
} from "./profileApi";

import "./profile.css";

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

const ALLOWED_AVATAR_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const profileSchema = z.object({
  first_name: z
    .string()
    .trim()
    .min(1, "First name is required")
    .max(100, "First name cannot exceed 100 characters"),
  last_name: z
    .string()
    .trim()
    .min(1, "Last name is required")
    .max(100, "Last name cannot exceed 100 characters"),
});

function ProfilePage() {
  const { user, updateUser } = useAuth();

  const [successMessage, setSuccessMessage] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [avatarError, setAvatarError] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      first_name: user?.first_name || "",
      last_name: user?.last_name || "",
    },
  });

  useEffect(() => {
    reset({
      first_name: user?.first_name || "",
      last_name: user?.last_name || "",
    });
  }, [user?.first_name, user?.last_name, reset]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile]);

  const profileMutation = useMutation({
    mutationFn: updateProfile,

    onSuccess: (updatedUser) => {
      updateUser(updatedUser);

      reset({
        first_name: updatedUser.first_name,
        last_name: updatedUser.last_name,
      });

      setSuccessMessage("Your profile has been updated.");
    },

    onError: () => {
      setSuccessMessage("");
    },
  });

  const uploadMutation = useMutation({
    mutationFn: uploadAvatar,

    onSuccess: (updatedUser) => {
      updateUser(updatedUser);
      setSelectedFile(null);
      setAvatarError("");
      setSuccessMessage("Your profile picture has been updated.");
    },

    onError: (error) => {
      setAvatarError(
        error.response?.data?.detail ||
        "Unable to upload your profile picture. Please try again."
      );
    },
  });

  const removeMutation = useMutation({
    mutationFn: removeAvatar,

    onSuccess: (updatedUser) => {
      updateUser(updatedUser);
      setSelectedFile(null);
      setAvatarError("");
      setSuccessMessage("Your profile picture has been removed.");
    },

    onError: (error) => {
      setAvatarError(
        error.response?.data?.detail ||
        "Unable to remove your profile picture. Please try again."
      );
    },
  });

  function handleFileSelection(event) {
    const file = event.target.files?.[0];

    // Allow selecting the same file again after cancelling.
    event.target.value = "";

    if (!file) return;

    setAvatarError("");
    setSuccessMessage("");

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setAvatarError("Choose a JPG, PNG or WebP image.");
      return;
    }

    if (file.size > MAX_AVATAR_SIZE) {
      setAvatarError("Image size cannot exceed 5 MB.");
      return;
    }

    setSelectedFile(file);
  }

  function handleAvatarUpload() {
    if (!selectedFile) return;

    setAvatarError("");
    setSuccessMessage("");
    uploadMutation.mutate(selectedFile);
  }

  function cancelAvatarSelection() {
    setSelectedFile(null);
    setAvatarError("");
  }

  function onSubmit(values) {
    setSuccessMessage("");

    profileMutation.mutate({
      first_name: values.first_name.trim(),
      last_name: values.last_name.trim(),
    });
  }

  const initials = `${user?.first_name?.[0] || ""}${
    user?.last_name?.[0] || ""
  }`.toUpperCase();

  const currentAvatarUrl = getAvatarUrl(user?.avatar_url);
  const displayedAvatar = previewUrl || currentAvatarUrl;

  const avatarBusy =
    uploadMutation.isPending || removeMutation.isPending;

  return (
    <div className="profile-page">
      <div className="profile-heading">
        <div>
          <p className="profile-eyebrow">ACCOUNT</p>
          <h1>My Profile</h1>
          <p>Manage your personal information.</p>
        </div>
      </div>

      <section className="profile-card">
        <div className="profile-card-heading">
          <div className="profile-avatar-large">
            {displayedAvatar ? (
              <img src={displayedAvatar} alt="Profile avatar" />
            ) : (
              initials || <UserRound size={30} />
            )}
          </div>

          <div className="profile-identity">
            <h2>
              {user?.first_name} {user?.last_name}
            </h2>
            <p>{user?.email}</p>
          </div>
        </div>

        <div className="avatar-management">
          <div className="avatar-management-copy">
            <strong>Profile picture</strong>
            <span>
              JPG, PNG or WebP. Maximum file size: 5 MB.
            </span>
          </div>

          <div className="avatar-actions">
            <label
              className={`btn btn-secondary avatar-select-button ${
                avatarBusy ? "avatar-control-disabled" : ""
              }`}
            >
              <Camera size={16} />
              {user?.avatar_url ? "Change photo" : "Choose photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelection}
                disabled={avatarBusy}
                hidden
              />
            </label>

            {selectedFile && (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleAvatarUpload}
                  disabled={avatarBusy}
                >
                  <Upload size={16} />
                  {uploadMutation.isPending ? "Uploading..." : "Upload"}
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={cancelAvatarSelection}
                  disabled={avatarBusy}
                >
                  <X size={16} />
                  Cancel
                </button>
              </>
            )}

            {!selectedFile && user?.avatar_url && (
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => {
                  setAvatarError("");
                  setSuccessMessage("");
                  removeMutation.mutate();
                }}
                disabled={avatarBusy}
              >
                <Trash2 size={16} />
                {removeMutation.isPending ? "Removing..." : "Remove"}
              </button>
            )}
          </div>
        </div>

        {avatarError && (
          <div className="profile-message profile-error">
            <AlertCircle size={17} />
            {avatarError}
          </div>
        )}

        <div className="profile-divider" />

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="profile-form-grid">
            <div className="profile-field">
              <label htmlFor="first_name">First name</label>
              <input
                id="first_name"
                className="form-input"
                {...register("first_name")}
              />
              {errors.first_name && (
                <span className="profile-field-error">
                  {errors.first_name.message}
                </span>
              )}
            </div>

            <div className="profile-field">
              <label htmlFor="last_name">Last name</label>
              <input
                id="last_name"
                className="form-input"
                {...register("last_name")}
              />
              {errors.last_name && (
                <span className="profile-field-error">
                  {errors.last_name.message}
                </span>
              )}
            </div>

            <div className="profile-field profile-email-field">
              <label htmlFor="profile-email">Email address</label>
              <div className="profile-email-input">
                <Mail size={17} />
                <input
                  id="profile-email"
                  className="form-input"
                  value={user?.email || ""}
                  disabled
                  readOnly
                />
              </div>
              <span className="profile-field-hint">
                Email address cannot be changed here.
              </span>
            </div>
          </div>

          {profileMutation.isError && (
            <div className="profile-message profile-error">
              <AlertCircle size={17} />
              Unable to update your profile. Please try again.
            </div>
          )}

          {successMessage && (
            <div className="profile-message profile-success">
              <CheckCircle2 size={17} />
              {successMessage}
            </div>
          )}

          <div className="profile-form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!isDirty || profileMutation.isPending}
            >
              <Save size={16} />
              {profileMutation.isPending ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default ProfilePage;
