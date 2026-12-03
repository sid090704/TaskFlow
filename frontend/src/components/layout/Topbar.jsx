import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";

import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  Settings,
} from "lucide-react";

import { useAuth } from "../../features/auth/AuthContext";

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

  const pageTitle = pageTitles[location.pathname] || "TaskFlow";

  const fullName = user
    ? `${user.first_name} ${user.last_name}`
    : "User";

  const avatarInitial = user?.first_name?.charAt(0)?.toUpperCase() || "U";

  const handleLogout = async () => {
    setIsLoggingOut(true);

    try {
      await logout();
    } catch (error) {
      // AuthContext clears local authentication even if
      // the backend logout request fails.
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

        <div>
          <h1 className="topbar-title">{pageTitle}</h1>
          <p className="topbar-breadcrumb">
            Workspace / {pageTitle}
          </p>
        </div>
      </div>

      <div className="topbar-actions">
        <div className="topbar-search">
          <Search size={17} />

          <input
            type="search"
            placeholder="Search..."
            aria-label="Search"
            disabled
          />

          <span className="search-shortcut">⌘ K</span>
        </div>

        <Link
          to="/notifications"
          className="topbar-icon-button"
          aria-label="Notifications"
        >
          <Bell size={19} />
        </Link>

        <div className="profile-menu-container">
          <button
            className="profile-menu-trigger"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-label="Open account menu"
          >
            <div className="profile-avatar">
              {avatarInitial}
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