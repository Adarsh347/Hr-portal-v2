import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./MainLayout.css";

function NavIcon({ name }) {
  const commonProps = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  const icons = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),

    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 11h18" />
      </>
    ),

    projects: (
      <>
        <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="M3 10h18" />
      </>
    ),

    estimates: (
      <>
        <path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
        <path d="M14 3v5h5" />
        <path d="M8 12h8M8 16h8" />
      </>
    ),

    requests: (
      <>
        <path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
        <path d="M14 3v5h5" />
        <path d="M8 12h8M8 16h5" />
        <path d="m15 17 2 2 4-4" />
      </>
    ),

    invoices: (
      <>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </>
    ),

    payments: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h3" />
      </>
    ),

    proposals: (
      <>
        <path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
        <path d="M14 3v5h5M8 12h8M8 16h6" />
      </>
    ),

    contracts: (
      <>
        <path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
        <path d="M14 3v5h5M8 12h7M8 16h4" />
        <path d="m13 18 2 2 4-4" />
      </>
    ),

    messages: (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8Z" />
      </>
    ),

    logout: (
      <>
        <path d="M10 17l5-5-5-5" />
        <path d="M15 12H3" />
        <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
      </>
    ),
  };

  return <svg {...commonProps}>{icons[name] || null}</svg>;
}

function ClientLayout() {
  const { user, logout } = useAuth();

  const navItems = [
    {
      to: "/client-dashboard",
      label: "Dashboard",
      icon: "dashboard",
    },
    {
      to: "/client-calendar",
      label: "Event Calendar",
      icon: "calendar",
    },
    {
      to: "/client-projects",
      label: "My Projects",
      icon: "projects",
    },
    {
      to: "/client-estimates",
      label: "Estimates",
      icon: "estimates",
    },
    {
      to: "/client-estimate-requests",
      label: "Estimate Requests",
      icon: "requests",
    },
    {
      to: "/client-invoices",
      label: "Invoices",
      icon: "invoices",
    },
    {
      to: "/client-payments",
      label: "Payments",
      icon: "payments",
    },
    {
      to: "/client-proposals",
      label: "Proposals",
      icon: "proposals",
    },
    {
      to: "/client-contracts",
      label: "My Contracts",
      icon: "contracts",
    },
    {
      to: "/client-messages",
      label: "Messages",
      icon: "messages",
    },
  ];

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

        <nav
          className="sidebar-nav"
          aria-label="Client navigation"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                isActive ? "active" : undefined
              }
            >
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div
            style={{
              padding: "12px 16px",
              marginBottom: "8px",
              fontSize: "14px",
            }}
          >
            <strong>{user?.name || "Client"}</strong>

            {user?.company && (
              <div
                style={{
                  opacity: 0.7,
                  marginTop: "4px",
                }}
              >
                {user.company}
              </div>
            )}
          </div>

          <button
            type="button"
            className="logout-button"
            onClick={logout}
          >
            <NavIcon name="logout" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>
              Welcome back, {user?.name || "Client"}
            </h1>
            <p>
              Here's an overview of your projects and account.
            </p>
          </div>
        </header>

          <section className="page-content client-page-content">
            <Outlet />
          </section>
      </main>
    </div>
  );
}

export default ClientLayout;