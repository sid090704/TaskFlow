import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Bell, ChevronDown, Menu, Search } from "lucide-react";

const pageTitles = {
  "/dashboard": "Dashboard",
  "/projects": "Projects",
  "/tasks": "My Tasks",
  "/notifications": "Notifications",
  "/settings": "Settings",
};

function Topbar() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const pageTitle = pageTitles[location.pathname] || "TaskFlow";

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
          <p className="topbar-breadcrumb">Workspace / {pageTitle}</p>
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
          >
            <div className="profile-avatar">U</div>
            <ChevronDown size={15} />
          </button>

          {menuOpen && (
            <div className="profile-dropdown">
              <div className="profile-dropdown-heading">
                <strong>Your account</strong>
                <span>Account menu</span>
              </div>

              <Link
                to="/settings"
                onClick={() => setMenuOpen(false)}
              >
                Settings
              </Link>
            </div>
          )}
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="mobile-navigation-panel">
          <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)}>
            Dashboard
          </Link>
          <Link to="/projects" onClick={() => setMobileMenuOpen(false)}>
            Projects
          </Link>
          <Link to="/tasks" onClick={() => setMobileMenuOpen(false)}>
            My Tasks
          </Link>
          <Link to="/notifications" onClick={() => setMobileMenuOpen(false)}>
            Notifications
          </Link>
          <Link to="/settings" onClick={() => setMobileMenuOpen(false)}>
            Settings
          </Link>
        </div>
      )}
    </header>
  );
}

export default Topbar;