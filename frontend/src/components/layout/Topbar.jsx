import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Settings,
  UserRound,
} from "lucide-react";

import { getAvatarUrl } from "../../features/auth/profileApi";
import { useAuth } from "../../features/auth/AuthContext";
import { getNotifications } from "../../features/notifications/notificationApi";

const pageTitles = {
  "/dashboard": "Dashboard",
  "/projects": "Projects",
  "/tasks": "My Tasks",
  "/notifications": "Notifications",
  "/settings": "Settings",
};

function Topbar() {
  const location = useLocation();
  const navigate = useNavigate();

  const { user, logout } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => getNotifications(),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const unreadCount = notifications.filter(
    (notification) => !notification.is_read
  ).length;

  const pageTitle = pageTitles[location.pathname] || "TaskFlow";

  const fullName = user
    ? `${user.first_name} ${user.last_name}`
    : "User";

  const avatarInitial =
    user?.first_name?.charAt(0)?.toUpperCase() || "U";

  const avatarUrl = getAvatarUrl(user?.avatar_url);

  const handleLogout = async () => {
    setIsLoggingOut(true);

    try {
      await logout();
    } catch (error) {
      console.error("Logout request failed:", error);
    } finally {
      setIsLoggingOut(false);
      setMenuOpen(false);
      navigate("/login", { replace: true });
    }
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          className="mobile-menu-button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle navigation"
        >
          <Menu size={21} />
        </button>

        <div className="topbar-heading">
          

          <div>
            <h1 className="topbar-title">{pageTitle}</h1>
            <p className="topbar-breadcrumb">
              Workspace / {pageTitle}
            </p>
          </div>
        </div>
      </div>

      <div className="topbar-actions">


        <Link
          to="/notifications"
          className="topbar-icon-button topbar-notifications-link"
          aria-label={
            unreadCount > 0
              ? `${unreadCount} unread notifications`
              : "Notifications"
          }
        >
          <Bell size={19} />

          {unreadCount > 0 && (
            <span className="topbar-notification-badge">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Link>

        <div className="profile-menu-container">
          <button
            className="profile-menu-trigger"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-label="Open account menu"
          >
            <div className="profile-avatar">
              {avatarUrl ? (
                <img src={avatarUrl} alt="" />
              ) : (
                avatarInitial
              )}
            </div>

            <ChevronDown size={15} />
          </button>

          {menuOpen && (
            <div className="profile-dropdown">
              <div className="profile-dropdown-heading">
                <strong>{fullName}</strong>
                <span>{user?.email}</span>
              </div>
              <Link
                to="/profile"
                onClick={() => setMenuOpen(false)}
              >
                <UserRound size={15} />
                My Profile
              </Link>

              <Link
                to="/settings"
                onClick={() => setMenuOpen(false)}
              >
                <Settings size={15} />
                Settings
              </Link>

              <button
                type="button"
                className="profile-logout-button"
                onClick={handleLogout}
                disabled={isLoggingOut}
              >
                <LogOut size={15} />
                {isLoggingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          )}
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="mobile-navigation-panel">
          <Link
            to="/dashboard"
            onClick={() => setMobileMenuOpen(false)}
          >
            Dashboard
          </Link>

          <Link
            to="/projects"
            onClick={() => setMobileMenuOpen(false)}
          >
            Projects
          </Link>

          <Link
            to="/tasks"
            onClick={() => setMobileMenuOpen(false)}
          >
            My Tasks
          </Link>

          <Link
            to="/notifications"
            onClick={() => setMobileMenuOpen(false)}
          >
            Notifications
            {unreadCount > 0 && ` (${unreadCount})`}
          </Link>

          <Link
            to="/settings"
            onClick={() => setMobileMenuOpen(false)}
          >
            Settings
          </Link>
        </div>
      )}
    </header>
  );
}

export default Topbar;