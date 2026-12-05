
import { Link } from "react-router-dom";
import { useTheme } from "../../app/ThemeContext";
import "./auth.css";

function AuthLayout({ children, subtitle }) {
  const { isDarkMode } = useTheme();

  return (
    <div className="auth-page">
      <Link to="/login" className="auth-brand" aria-label="TaskFlow home">
        <img
          src={
            isDarkMode
              ? "/taskflow-logo-dark.svg"
              : "/taskflow-logo-light.svg"
          }
          alt="TaskFlow"
          className="auth-brand-logo"
        />
      </Link>

      <div className="auth-container">
        <div className="auth-heading">
          <h1>{subtitle}</h1>
          <p>
            Your workspace for better teamwork and productivity.
          </p>
        </div>

        {children}
      </div>

      <footer className="auth-footer">
        © {new Date().getFullYear()} TaskFlow. All rights reserved.
      </footer>
    </div>
  );
}

export default AuthLayout;
