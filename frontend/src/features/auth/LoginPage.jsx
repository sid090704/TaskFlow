import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";

import AuthLayout from "./AuthLayout";
import { loginSchema } from "./authSchemas";
import { useAuth } from "./AuthContext";

function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");

  const navigate = useNavigate();
  const { login } = useAuth();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data) => {
    setServerError("");

    try {
      await login(data);

      navigate("/dashboard", { replace: true });
    } catch (error) {
      const message =
        error.response?.data?.detail ||
        "Login failed. Please try again.";

      setServerError(message);
    }
  };

  return (
    <AuthLayout subtitle="Welcome back">
      <form className="auth-form" onSubmit={handleSubmit(onSubmit)}>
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
              placeholder="Enter your password"
              autoComplete="current-password"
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

        {serverError && (
          <div className="auth-error-message">
            {serverError}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary auth-submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Signing in..." : "Sign in"}
        </button>

        <p className="auth-switch">
          Don't have an account?{" "}
          <Link to="/register">Create an account</Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export default LoginPage; 
