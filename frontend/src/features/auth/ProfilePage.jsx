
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
} from "lucide-react";

import { useAuth } from "./AuthContext";
import { updateProfile } from "./profileApi";

import "./profile.css";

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
  }, [user, reset]);

  const mutation = useMutation({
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

  function onSubmit(values) {
    setSuccessMessage("");

    mutation.mutate({
      first_name: values.first_name.trim(),
      last_name: values.last_name.trim(),
    });
  }

  const initials = `${user?.first_name?.[0] || ""}${
    user?.last_name?.[0] || ""
  }`.toUpperCase();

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
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="Profile avatar" />
            ) : (
              initials || <UserRound size={30} />
            )}
          </div>

          <div>
            <h2>
              {user?.first_name} {user?.last_name}
            </h2>
            <p>{user?.email}</p>
          </div>
        </div>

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

          {mutation.isError && (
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
              disabled={!isDirty || mutation.isPending}
            >
              <Save size={16} />
              {mutation.isPending ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default ProfilePage;
