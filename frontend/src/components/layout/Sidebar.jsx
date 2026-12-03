import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Bell,
  Settings,
  Layers,
} from "lucide-react";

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
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-icon">
          <Layers size={21} />
        </div>
        <span>TaskFlow</span>
      </div>

      <div className="workspace-selector">
        <div className="workspace-avatar">T</div>

        <div className="workspace-info">
          <span className="workspace-label">WORKSPACE</span>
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
        <div className="sidebar-user-avatar">U</div>

        <div className="sidebar-user-info">
          <strong>Your account</strong>
          <span>TaskFlow member</span>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;