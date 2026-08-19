import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { NavLink } from "react-router";
import { useAuth } from "../auth/AuthContext";

type DashboardLayoutProps = {
  role: string;
  title: string;
  children: ReactNode;
};

function DashboardLayout({
  role,
  title,
  children,
}: DashboardLayoutProps) {
  // ✅ HELYES: A Hook-ok és az őket használó függvény a komponensen belül vannak.
  const navigate = useNavigate();
  const { signOut } = useAuth();

  async function handleLogout() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          Transport Control
        </div>
        
        {/* A kód többi része változatlan... */}
        <div className="sidebar-role">
          {role}
        </div>
        
        <nav className="sidebar-nav">
          <NavLink
            to={`/${role.toLowerCase()}`}
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >
            Dashboard
          </NavLink>

          <button
            type="button"
            className="sidebar-link sidebar-button"
            onClick={handleLogout}
          >
            Logout
          </button>
        </nav>
      </aside>

      <main className="dashboard-main">
        <header className="topbar">
          <h1>{title}</h1>
          <div className="topbar-user">
            Logged in as {role}
          </div>
        </header>

        <div className="page-content">
          {children}
        </div>
      </main>
    </div>
  );
}

export default DashboardLayout;