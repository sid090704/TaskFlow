
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Bell,
  Settings,
  Layers,
} from "lucide-react";
import { useTheme } from "../../app/ThemeContext";
import { useAuth } from "../../features/auth/AuthContext";
import { getAvatarUrl } from "../../features/auth/profileApi";

const navigation = [
  {
    label: "WORKSPACE",
    items: [
      { name: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
      { name: "Projects", path: "/projects", icon: FolderKanban },
      { name: "My Tasks", path: "/tasks", icon: CheckSquare },
    ],
  },
  {
    label: "PREFERENCES",
    items: [
      { name: "Notifications", path: "/notifications", icon: Bell },
      { name: "Settings", path: "/settings", icon: Settings },
    ],
  },
];

function Sidebar() {
  const { user } = useAuth();
  const { isDarkMode } = useTheme();

  const fullName = user
    ? `${user.first_name || ""} ${user.last_name || ""}`.trim()
    : "Your account";

  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "U";

  const avatarUrl = getAvatarUrl(user?.avatar_url);

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <img
          src={
            isDarkMode
              ? "/taskflow-logo-dark.svg"
              : "/taskflow-logo-light.svg"
          }
          alt="TaskFlow"
          className="sidebar-brand-logo"
        />
      </div>

      <div className="workspace-selector">
        <div className="workspace-avatar" aria-hidden="true">
          <Layers size={19} />
        </div>

        <div className="workspace-info">
          <span className="workspace-label">PERSONAL WORKSPACE</span>
          <strong>My Workspace</strong>
        </div>
      </div>

      <nav className="sidebar-navigation">
        {navigation.map((section) => (
          <div className="nav-section" key={section.label}>
            <p className="nav-section-label">{section.label}</p>

            {section.items.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `nav-link ${isActive ? "active" : ""}`
                  }
                >
                  <Icon size={18} strokeWidth={1.9} />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-user-avatar">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" />
          ) : (
            initials
          )}
        </div>

        <div className="sidebar-user-info">
          <strong>{fullName}</strong>
          <span>{user?.email || "TaskFlow account"}</span>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
