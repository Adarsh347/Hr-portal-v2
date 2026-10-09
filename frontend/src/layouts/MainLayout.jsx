import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./MainLayout.css";
import { useEffect, useState } from "react";
import api from "../services/api";

function MainLayout() {
  const { user, logout } = useAuth();

  const isHR =
    user?.role === "HR_ADMIN" ||
    user?.role === "SUPER_ADMIN";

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
  const [showNotifications, setShowNotifications] =
    useState(false);
  const [notificationLoading, setNotificationLoading] =
    useState(false);

  const unreadNotificationCount =
    notifications.filter(
      (notification) => !notification.is_read
    ).length;

  const loadNotifications = async () => {
    try {
      setNotificationLoading(true);

      const response = await api.get(
        "projects/notifications/"
      );

      setNotifications(response.data);
    } catch (err) {
      console.error(
        "Load notifications error:",
        err
      );
    } finally {
      setNotificationLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();

    const interval = setInterval(() => {
      loadNotifications();
    }, 30000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  const handleMarkNotificationRead = async (
    notification
  ) => {
    if (notification.is_read) {
      return;
    }

    try {
      await api.patch(
        `projects/notifications/${notification.id}/`,
        {
          is_read: true,
        }
      );

      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id
            ? {
                ...item,
                is_read: true,
              }
            : item
        )
      );
    } catch (err) {
      console.error(
        "Mark notification read error:",
        err
      );
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await api.patch(
        "projects/notifications/mark-all-read/"
      );

      setNotifications((current) =>
        current.map((item) => ({
          ...item,
          is_read: true,
        }))
      );
    } catch (err) {
      console.error(
        "Mark all notifications read error:",
        err
      );
    }
  };

  return (
    <div className="app-layout">
      {/* ==============================
          SIDEBAR
      =============================== */}

      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon">HR</div>

          <div>
            <h2>HR Portal</h2>
            <span>Management System</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/dashboard">
            📊 Dashboard
          </NavLink>

          <NavLink to="/attendance">
            🕐 Attendance
          </NavLink>

          <NavLink to="/leave">
            🌴 Leave
          </NavLink>

          <NavLink to="/payroll">
            💰 Payroll
          </NavLink>

          <NavLink to="/projects">
            📁 Projects
          </NavLink>
          {canReviewProjectFeedback && (
            <NavLink to="/project-feedback">
              ⭐ Project Feedback
            </NavLink>
          )}
          <NavLink to="/clients">👥 Clients</NavLink>
          <NavLink to="/estimates">🧾 Estimates</NavLink>
          {canReviewEstimateRequests && (
            <NavLink to="/estimate-requests">📝 Estimate Requests</NavLink>
          )}
          <NavLink to="/invoices">🧾 Invoices</NavLink>
          <NavLink to="/invoices/recurring">🔁 Recurring Invoices</NavLink>
          <NavLink to="/payments">Payments</NavLink>
          <NavLink to="/proposals">Proposals</NavLink>

          {isHR && (
            <>
              <div className="nav-section">
                MANAGEMENT
              </div>

              <NavLink to="/employees">
                👥 Employees
              </NavLink>

              <NavLink to="/attendance-management">
                🗓️ Attendance Management
              </NavLink>

              <NavLink to="/reports">
                📈 Reports
              </NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-bottom">
          <NavLink to="/settings">
            ⚙️ Settings
          </NavLink>

          <button
            className="logout-button"
            onClick={logout}
          >
            🚪 Logout
          </button>
        </div>
      </aside>

      {/* ==============================
          MAIN CONTENT
      =============================== */}

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>
              Welcome back, {user?.name}
            </h1>

            <p>
              Here's what's happening with your
              work today.
            </p>
          </div>

          {/* ==============================
              RIGHT SIDE OF TOPBAR
          =============================== */}

          <div className="topbar-right">
            {/* ==============================
                NOTIFICATIONS
            =============================== */}

            <div className="notification-wrapper">
              <button
                type="button"
                className="notification-button"
                onClick={() =>
                  setShowNotifications(
                    (current) => !current
                  )
                }
                aria-label="Notifications"
              >
                🔔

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
                  {/* Header */}

                  <div className="notification-header">
                    <div>
                      <strong>
                        Notifications
                      </strong>

                      <span>
                        {unreadNotificationCount} unread
                      </span>
                    </div>

                    {unreadNotificationCount >
                      0 && (
                      <button
                        type="button"
                        className="mark-all-read-button"
                        onClick={
                          handleMarkAllNotificationsRead
                        }
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  {/* Body */}

                  <div className="notification-list">
                    {notificationLoading ? (
                      <div className="notification-empty">
                        Loading notifications...
                      </div>
                    ) : notifications.length ===
                      0 ? (
                      <div className="notification-empty">
                        <div className="notification-empty-icon">
                          🔕
                        </div>

                        <p>
                          No notifications
                        </p>

                        <span>
                          You're all caught up.
                        </span>
                      </div>
                    ) : (
                      notifications.map(
                        (notification) => (
                          <button
                            type="button"
                            key={
                              notification.id
                            }
                            className={`notification-item ${
                              !notification.is_read
                                ? "unread"
                                : ""
                            }`}
                            onClick={() =>
                              handleMarkNotificationRead(
                                notification
                              )
                            }
                          >
                            <div className="notification-icon">
                              {notification.notification_type ===
                              "MENTION"
                                ? "💬"
                                : "🔔"}
                            </div>

                            <div className="notification-content">
                              <strong>
                                {
                                  notification.title
                                }
                              </strong>

                              <p>
                                {
                                  notification.message
                                }
                              </p>

                              <span>
                                {new Date(
                                  notification.created_at
                                ).toLocaleString(
                                  "en-IN",
                                  {
                                    dateStyle:
                                      "medium",
                                    timeStyle:
                                      "short",
                                  }
                                )}
                              </span>
                            </div>

                            {!notification.is_read && (
                              <span className="notification-unread-dot" />
                            )}
                          </button>
                        )
                      )
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ==============================
                USER MENU
            =============================== */}

            <div className="user-menu">
              <div className="avatar">
                {user?.name
                  ?.charAt(0)
                  ?.toUpperCase()}
              </div>

              <div>
                <strong>
                  {user?.name}
                </strong>

                <span>
                  {user?.designation}
                </span>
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
