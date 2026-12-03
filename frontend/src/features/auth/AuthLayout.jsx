import { Layers } from "lucide-react";
import { Link } from "react-router-dom";
import "./auth.css";

function AuthLayout({ children, subtitle }) {
  return (
    <div className="auth-page">
      <div className="auth-brand">
        <div className="brand-icon">
          <Layers size={21} />
        </div>
        <span>TaskFlow</span>
      </div>

      <div className="auth-container">
        <div className="auth-heading">
          <h1>{subtitle}</h1>
          <p>Your workspace for better teamwork and productivity.</p>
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