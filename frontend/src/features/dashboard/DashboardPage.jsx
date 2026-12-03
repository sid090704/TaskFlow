import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckSquare,
  FolderKanban,
  Plus,
  Users,
} from "lucide-react";

function DashboardPage() {
  return (
    <div className="dashboard-page">
      <section className="dashboard-welcome">
        <div>
          <p className="dashboard-eyebrow">YOUR WORKSPACE</p>
          <h2>Welcome to TaskFlow 👋</h2>
          <p>
            Organize your work, manage projects, and keep everything
            moving forward.
          </p>
        </div>

        <Link to="/projects" className="btn btn-primary">
          <Plus size={17} />
          Create a project
        </Link>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <h3>Get started</h3>
            <p>Set up your workspace and start managing your work.</p>
          </div>
        </div>

        <div className="getting-started-grid">
          <Link to="/projects" className="getting-started-card">
            <div className="getting-started-icon purple">
              <FolderKanban size={21} />
            </div>

            <h4>Create your first project</h4>
            <p>
              Create a project to organize tasks and collaborate with
              your team.
            </p>

            <span>
              Go to Projects <ArrowRight size={15} />
            </span>
          </Link>

          <Link to="/tasks" className="getting-started-card">
            <div className="getting-started-icon green">
              <CheckSquare size={21} />
            </div>

            <h4>Manage your tasks</h4>
            <p>
              Keep track of your work, priorities, and task progress
              in one place.
            </p>

            <span>
              View My Tasks <ArrowRight size={15} />
            </span>
          </Link>

          <Link to="/projects" className="getting-started-card">
            <div className="getting-started-icon orange">
              <Users size={21} />
            </div>

            <h4>Collaborate with your team</h4>
            <p>
              Add team members to projects and work together toward
              shared goals.
            </p>

            <span>
              Explore Projects <ArrowRight size={15} />
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}

export default DashboardPage;