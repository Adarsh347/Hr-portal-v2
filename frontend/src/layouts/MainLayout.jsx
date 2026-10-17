import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./MainLayout.css";
import { useEffect, useState } from "react";
import api from "../services/api";

/* =========================
   Reusable SVG Navigation Icon
========================= */

function NavIcon({ name, size = 19 }) {
  const paths = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),

    people: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="10" cy="7" r="4" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),

    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 11h18" />
      </>
    ),

    leave: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),

    payroll: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h4" />
      </>
    ),

    reports: (
      <>
        <path d="M3 3v18h18" />
        <path d="m7 14 4-4 4 3 5-7" />
      </>
    ),

    projects: (
      <>
        <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      </>
    ),

    clients: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20v-2a6 6 0 0 1 12 0v2" />
        <path d="M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 4v2" />
      </>
    ),

    feedback: (
      <>
        <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" />
      </>
    ),

    documents: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h8" />
      </>
    ),

    invoices: (
      <>
        <path d="M4 2h16v20l-4-2-4 2-4-2-4 2Z" />
        <path d="M8 8h8M8 12h8" />
      </>
    ),

    payments: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h3" />
      </>
    ),

    contracts: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h5" />
      </>
    ),

    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.5 2.6-.08-.03a1.7 1.7 0 0 0-1.85.35 1.7 1.7 0 0 0-.7 1.37v.1h-3v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.85-.12l-.08.03-1.5-2.6.06-.06A1.7 1.7 0 0 0 8.55 15a1.7 1.7 0 0 0-1.36-.7h-.1v-3h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0 .12-1.85l-.03-.08 2.6-1.5.06.06a1.7 1.7 0 0 0 1.88.34 1.7 1.7 0 0 0 1.1-1.6v-.1h3v.1a1.7 1.7 0 0 0 .7 1.36 1.7 1.7 0 0 0 1.85.12l.08-.03 1.5 2.6-.06.06A1.7 1.7 0 0 0 21.2 11a1.7 1.7 0 0 0 1.36.7h.1v3h-.1a1.7 1.7 0 0 0-1.6 1.1Z" />
      </>
    ),

    logout: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
      </>
    ),

    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),

    message: (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8Z" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name] || paths.documents}
    </svg>
  );
}

/* =========================
   Main Layout
========================= */

function MainLayout() {
  const { user, logout } = useAuth();

  const isHR = ["HR_ADMIN", "SUPER_ADMIN"].includes(user?.role);
  const isEmployee = user?.role === "EMPLOYEE";

  const canManageContracts = [
    "SUPER_ADMIN",
    "HR_ADMIN",
    "MANAGER",
    "FINANCE",
  ].includes(user?.role);

  const canReviewEstimateRequests = [
    "HR",
    "HR_ADMIN",
    "MANAGER",
    "SUPER_ADMIN",
  ].includes(user?.role);

  const canReviewProjectFeedback = [
    "HR",
    "HR_ADMIN",
    "MANAGER",
    "SUPER_ADMIN",
  ].includes(user?.role);

  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);

  const unreadNotificationCount = notifications.filter(
    (notification) => !notification.is_read
  ).length;

  useEffect(() => {
    let active = true;

    const loadNotifications = async () => {
      try {
        setNotificationLoading(true);

        const response = await api.get("projects/notifications/");

        if (active) {
          setNotifications(response.data);
        }
      } catch (err) {
        console.error("Load notifications error:", err);
      } finally {
        if (active) {
          setNotificationLoading(false);
        }
      }
    };

    loadNotifications();

    const interval = setInterval(loadNotifications, 30000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const handleMarkNotificationRead = async (notification) => {
    if (notification.is_read) return;

    try {
      await api.patch(
        `projects/notifications/${notification.id}/`,
        { is_read: true }
      );

      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id
            ? { ...item, is_read: true }
            : item
        )
      );
    } catch (err) {
      console.error("Mark notification read error:", err);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await api.patch("projects/notifications/mark-all-read/");

      setNotifications((current) =>
        current.map((item) => ({ ...item, is_read: true }))
      );
    } catch (err) {
      console.error("Mark all notifications read error:", err);
    }
  };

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
          <div className="nav-section">OVERVIEW</div>

          {isHR ? (
            <NavLink to="/hr-dashboard">
              <NavIcon name="dashboard" />
              <span>HR Dashboard</span>
            </NavLink>
          ) : (
            <NavLink to="/dashboard">
              <NavIcon name="dashboard" />
              <span>Dashboard</span>
            </NavLink>
          )}

          <div className="nav-section">PEOPLE</div>

          {isHR && (
            <NavLink to="/employees">
              <NavIcon name="people" />
              <span>Employees</span>
            </NavLink>
          )}

          <NavLink to="/attendance">
            <NavIcon name="calendar" />
            <span>Attendance</span>
          </NavLink>

          {isHR && (
            <NavLink to="/attendance-management">
              <NavIcon name="calendar" />
              <span>Attendance Management</span>
            </NavLink>
          )}

          <NavLink to="/leave">
            <NavIcon name="leave" />
            <span>Leave</span>
          </NavLink>

          <NavLink to="/calendar">
            <NavIcon name="calendar" />
            <span>Event Calendar</span>
          </NavLink>

          {!isEmployee && (
            <NavLink to="/payroll">
              <NavIcon name="payroll" />
              <span>Payroll</span>
            </NavLink>
          )}

          {/* Existing Client Chat */}
          <NavLink to="/client-chat">
            <NavIcon name="message" />
            <span>Client Chat</span>
          </NavLink>

          {/* New Internal Project Chat */}
          <NavLink to="/project-chat">
            <NavIcon name="message" />
            <span>Project Chat</span>
          </NavLink>

          {isHR && (
            <NavLink to="/reports">
              <NavIcon name="reports" />
              <span>Reports</span>
            </NavLink>
          )}

          <div className="nav-section">PROJECTS & CLIENTS</div>

          <NavLink to="/projects">
            <NavIcon name="projects" />
            <span>Projects</span>
          </NavLink>

          {isEmployee && (
            <NavLink to="/tasks">
              <NavIcon name="documents" />
              <span>Tasks</span>
            </NavLink>
          )}

          {!isEmployee && (
            <NavLink to="/clients">
              <NavIcon name="clients" />
              <span>Clients</span>
            </NavLink>
          )}

          {canReviewProjectFeedback && (
            <NavLink to="/project-feedback">
              <NavIcon name="feedback" />
              <span>Project Feedback</span>
            </NavLink>
          )}

          {!isEmployee && (
            <NavLink to="/estimates">
              <NavIcon name="documents" />
              <span>Estimates</span>
            </NavLink>
          )}

          {canReviewEstimateRequests && (
            <NavLink to="/estimate-requests">
              <NavIcon name="documents" />
              <span>Estimate Requests</span>
            </NavLink>
          )}

          {!isEmployee && (
            <NavLink to="/invoices">
              <NavIcon name="invoices" />
              <span>Invoices</span>
            </NavLink>
          )}

          {!isEmployee && (
            <NavLink to="/invoices/recurring">
              <NavIcon name="invoices" />
              <span>Recurring Invoices</span>
            </NavLink>
          )}

          {!isEmployee && (
            <NavLink to="/payments">
              <NavIcon name="payments" />
              <span>Payments</span>
            </NavLink>
          )}

          {!isEmployee && (
            <NavLink to="/proposals">
              <NavIcon name="documents" />
              <span>Proposals</span>
            </NavLink>
          )}

          {canManageContracts && (
            <NavLink to="/contracts">
              <NavIcon name="contracts" />
              <span>Contracts</span>
            </NavLink>
          )}
        </nav>

        <div className="sidebar-bottom">
          <NavLink to="/settings">
            <NavIcon name="settings" />
            <span>Settings</span>
          </NavLink>

          <button className="logout-button" onClick={logout}>
            <NavIcon name="logout" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>Welcome back, {user?.name}</h1>
            <p>Here's what's happening with your work today.</p>
          </div>

          <div className="topbar-right">
            <div className="notification-wrapper">
              <button
                type="button"
                className="notification-button"
                onClick={() =>
                  setShowNotifications((current) => !current)
                }
                aria-label="Notifications"
                aria-expanded={showNotifications}
              >
                <NavIcon name="bell" size={21} />

                {unreadNotificationCount > 0 && (
                  <span className="notification-badge">
                    {unreadNotificationCount > 99
                      ? "99+"
                      : unreadNotificationCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="notification-dropdown">
                  <div className="notification-header">
                    <div>
                      <strong>Notifications</strong>
                      <span>{unreadNotificationCount} unread</span>
                    </div>

                    {unreadNotificationCount > 0 && (
                      <button
                        type="button"
                        className="mark-all-read-button"
                        onClick={handleMarkAllNotificationsRead}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="notification-list">
                    {notificationLoading ? (
                      <div className="notification-empty">
                        Loading notifications...
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="notification-empty">
                        <div className="notification-empty-icon">
                          <NavIcon name="bell" size={26} />
                        </div>
                        <p>No notifications</p>
                        <span>You're all caught up.</span>
                      </div>
                    ) : (
                      notifications.map((notification) => (
                        <button
                          type="button"
                          key={notification.id}
                          className={`notification-item ${
                            !notification.is_read ? "unread" : ""
                          }`}
                          onClick={() =>
                            handleMarkNotificationRead(notification)
                          }
                        >
                          <div className="notification-icon">
                            <NavIcon
                              name={
                                notification.notification_type === "MENTION"
                                  ? "message"
                                  : "bell"
                              }
                              size={18}
                            />
                          </div>

                          <div className="notification-content">
                            <strong>{notification.title}</strong>
                            <p>{notification.message}</p>
                            <span>
                              {new Date(
                                notification.created_at
                              ).toLocaleString("en-IN", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </span>
                          </div>

                          {!notification.is_read && (
                            <span className="notification-unread-dot" />
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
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