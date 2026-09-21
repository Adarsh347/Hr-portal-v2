import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./MainLayout.css";

function MainLayout() {
  const { user, logout } = useAuth();

  const isHR =
    user?.role === "HR_ADMIN" ||
    user?.role === "SUPER_ADMIN";

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon">HR</div>
          <div>
            <h2>HR Portal</h2>
            <span>Management System</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/dashboard">📊 Dashboard</NavLink>
          <NavLink to="/attendance">🕐 Attendance</NavLink>
          <NavLink to="/leave">🌴 Leave</NavLink>
          <NavLink to="/payroll">💰 Payroll</NavLink>
          <NavLink to="/projects">📁 Projects</NavLink>

          {isHR && (
            <>
              <div className="nav-section">MANAGEMENT</div>
              <NavLink to="/employees">👥 Employees</NavLink>
              <NavLink to="/attendance-management">🗓️ Attendance Management</NavLink>
              <NavLink to="/reports">📈 Reports</NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-bottom">
          <NavLink to="/settings">⚙️ Settings</NavLink>

          <button className="logout-button" onClick={logout}>
            🚪 Logout
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>Welcome back, {user?.name}</h1>
            <p>Here's what's happening with your work today.</p>
          </div>

          <div className="user-menu">
            <div className="avatar">
              {user?.name?.charAt(0)?.toUpperCase()}
            </div>

            <div>
              <strong>{user?.name}</strong>
              <span>{user?.designation}</span>
            </div>
          </div>
        </header>

        <section className="page-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}

export default MainLayout;