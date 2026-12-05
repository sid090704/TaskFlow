
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  ChevronRight,
  CircleUserRound,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../../app/ThemeContext";
import { getNotifications } from "../notifications/notificationApi";

import "./settings.css";

function SettingsPage() {
  const { user } = useAuth();
  const { theme, isDarkMode, toggleTheme } = useTheme();

  const {
    data: notifications = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => getNotifications(),
    staleTime: 30 * 1000,
  });

  const unreadCount = notifications.filter(
    (notification) => !notification.is_read
  ).length;

  const fullName = [user?.first_name, user?.last_name]
    .filter(Boolean)
    .join(" ");

  const initials = [user?.first_name, user?.last_name]
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase())
    .join("")
    .slice(0, 2);

  return (
    <div className="settings-page">
      <section className="settings-intro">
        <div className="settings-intro-icon">
          <ShieldCheck size={23} />
        </div>

        <div>
          <h2>Settings</h2>
          <p>
            Manage your account information and personalize
            your TaskFlow experience.
          </p>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <div>
            <h3>Appearance</h3>
            <p>Choose how TaskFlow looks on your device.</p>
          </div>
        </div>

        <div className="settings-options">
          <div className="settings-option settings-theme-option">
            <div className="settings-option-icon appearance-icon">
              {isDarkMode ? (
                <Moon size={20} />
              ) : (
                <Sun size={20} />
              )}
            </div>

            <div className="settings-option-content">
              <strong>Dark mode</strong>
              <span>
                {isDarkMode
                  ? "Dark appearance is currently enabled."
                  : "Use a darker appearance across TaskFlow."}
              </span>
            </div>

            <button
              type="button"
              className={`theme-toggle ${isDarkMode ? "active" : ""}`}
              onClick={toggleTheme}
              role="switch"
              aria-checked={isDarkMode}
              aria-label="Toggle dark mode"
            >
              <span className="theme-toggle-thumb" />
            </button>
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <div>
            <h3>Account</h3>
            <p>Your personal information and account details.</p>
          </div>
        </div>

        <div className="settings-account-card">
          <div className="settings-account-avatar">
            {initials || <UserRound size={25} />}
          </div>

          <div className="settings-account-info">
            <strong>{fullName || "TaskFlow user"}</strong>
            <span>{user?.email || "Email unavailable"}</span>
            <small>TaskFlow account</small>
          </div>

          <Link
            to="/profile"
            className="btn btn-secondary settings-edit-button"
          >
            Edit profile
            <ChevronRight size={16} />
          </Link>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <div>
            <h3>Workspace activity</h3>
            <p>Review updates related to your work.</p>
          </div>
        </div>

        <div className="settings-options">
          <Link
            to="/notifications"
            className="settings-option"
          >
            <div className="settings-option-icon notification-icon">
              <Bell size={20} />
            </div>

            <div className="settings-option-content">
              <strong>Notifications</strong>
              <span>
                View task assignments, project updates, and other
                activity.
              </span>
            </div>

            <div className="settings-option-meta">
              {isLoading ? (
                <span className="settings-meta-muted">
                  Loading...
                </span>
              ) : isError ? (
                <span className="settings-meta-muted">
                  Unavailable
                </span>
              ) : (
                <span className="settings-unread-count">
                  {unreadCount} unread
                </span>
              )}

              <ChevronRight size={18} />
            </div>
          </Link>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <div>
            <h3>Account management</h3>
            <p>Manage your profile and account information.</p>
          </div>
        </div>

        <div className="settings-options">
          <Link to="/profile" className="settings-option">
            <div className="settings-option-icon profile-icon">
              <CircleUserRound size={20} />
            </div>

            <div className="settings-option-content">
              <strong>Personal information</strong>
              <span>
                Update your name and review your registered email.
              </span>
            </div>

            <ChevronRight
              size={18}
              className="settings-option-arrow"
            />
          </Link>

          <div className="settings-option settings-option-static">
            <div className="settings-option-icon email-icon">
              <Mail size={20} />
            </div>

            <div className="settings-option-content">
              <strong>Email address</strong>
              <span>
                Your registered email is used to identify your
                TaskFlow account.
              </span>
            </div>

            <span className="settings-readonly-label">
              Read only
            </span>
          </div>
        </div>
      </section>

      <p className="settings-footer-note">
        Your appearance preference is saved on this device.
      </p>
    </div>
  );
}

export default SettingsPage;
