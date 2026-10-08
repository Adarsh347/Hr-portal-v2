import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./MainLayout.css";

function ClientLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon">HR</div>

          <div>
            <h2>HR Portal</h2>
            <span>Client Portal</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/client-dashboard">
            📊 Dashboard
          </NavLink>

          <NavLink to="/client-projects">
            📁 My Projects
          </NavLink>

          <NavLink to="/client-estimates">
            🧾 Estimates
          </NavLink>

          <NavLink to="/client-estimate-requests">
            📝 Estimate Requests
          </NavLink>

          <NavLink to="/client-invoices">
            🧾 Invoices
          </NavLink>

          <NavLink to="/client-payments">
            💳 Payments
          </NavLink>

          <NavLink to="/client-proposals">
            📄 Proposals
          </NavLink>
        </nav>

        <div className="sidebar-bottom">
          <div
            style={{
              padding: "12px 16px",
              marginBottom: "8px",
              fontSize: "14px",
            }}
          >
            <strong>{user?.name}</strong>
            {user?.company && (
              <div style={{ opacity: 0.7 }}>
                {user.company}
              </div>
            )}
          </div>

          <button
            className="logout-button"
            onClick={logout}
          >
            🚪 Logout
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>
              Welcome back, {user?.name}
            </h1>

            <p>
              Here's an overview of your projects and account.
            </p>
          </div>
        </header>

        <Outlet />
      </main>
    </div>
  );
}

export default ClientLayout;
