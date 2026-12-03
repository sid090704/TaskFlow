
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
} from "lucide-react";

import AuthLayout from "./AuthLayout";
import { registerSchema } from "./authSchemas";
import { registerUser } from "./authApi";

function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data) => {
    setServerError("");
    setSuccessMessage("");

    const { confirm_password, ...userData } = data;

    try {
      await registerUser(userData);

      setSuccessMessage(
        "Account created successfully. You can now sign in."
      );

      setTimeout(() => {
        navigate("/login");
      }, 1200);
    } catch (error) {
      const message =
        error.response?.data?.detail ||
        "Registration failed. Please try again.";

      setServerError(message);
    }
  };

  return (
    <AuthLayout subtitle="Create your account">
      <form className="auth-form" onSubmit={handleSubmit(onSubmit)}>
        <div className="auth-name-fields">
          <div className="form-group">
            <label className="form-label" htmlFor="first_name">
              First name
            </label>

            <input
              id="first_name"
              className="form-input"
              placeholder="First name"
              autoComplete="given-name"
              {...register("first_name")}
            />

            {errors.first_name && (
              <span className="field-error">
                {errors.first_name.message}
              </span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="last_name">
              Last name
            </label>

            <input
              id="last_name"
              className="form-input"
              placeholder="Last name"
              autoComplete="family-name"
              {...register("last_name")}
            />

            {errors.last_name && (
              <span className="field-error">
                {errors.last_name.message}
              </span>
            )}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="email">
            Email address
          </label>

          <div className="auth-input-wrapper">
            <Mail size={17} />

            <input
              id="email"
              type="email"
              className="form-input auth-input"
              placeholder="you@example.com"
              autoComplete="email"
              {...register("email")}
            />
          </div>

          {errors.email && (
            <span className="field-error">
              {errors.email.message}
            </span>
          )}
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="password">
            Password
          </label>

          <div className="auth-input-wrapper">
            <LockKeyhole size={17} />

            <input
              id="password"
              type={showPassword ? "text" : "password"}
              className="form-input auth-input"
              placeholder="At least 8 characters"
              autoComplete="new-password"
              {...register("password")}
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={
                showPassword ? "Hide password" : "Show password"
              }
            >
              {showPassword ? (
                <EyeOff size={17} />
              ) : (
                <Eye size={17} />
              )}
            </button>
          </div>

          {errors.password && (
            <span className="field-error">
              {errors.password.message}
            </span>
          )}
        </div>

        <div className="form-group">
          <label
            className="form-label"
            htmlFor="confirm_password"
          >
            Confirm password
          </label>

          <div className="auth-input-wrapper">
            <LockKeyhole size={17} />

            <input
              id="confirm_password"
              type="password"
              className="form-input auth-input"
              placeholder="Re-enter your password"
              autoComplete="new-password"
              {...register("confirm_password")}
            />
          </div>

          {errors.confirm_password && (
            <span className="field-error">
              {errors.confirm_password.message}
            </span>
          )}
        </div>

        {serverError && (
          <div className="auth-error-message">
            {serverError}
          </div>
        )}

        {successMessage && (
          <div className="auth-success-message">
            {successMessage}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary auth-submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Creating account..." : "Create account"}
        </button>

        <p className="auth-switch">
          Already have an account?{" "}
          <Link to="/login">Sign in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export default RegisterPage;
