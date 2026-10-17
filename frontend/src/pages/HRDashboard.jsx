import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  Cake,
  CalendarDays,
  Clock,
  Leaf,
  PartyPopper,
  Trophy,
  Umbrella,
  Users,
  Wallet,
  ArrowRight,
} from "lucide-react";
import api from "../services/api";
import UpcomingEvents from "../components/UpcomingEvents";
import "./HRDashboard.css";

function formatDate(value) {
  if (!value) return "—";

  return new Date(`${value}T00:00:00`).toLocaleDateString(
    undefined,
    { day: "numeric", month: "short", year: "numeric" }
  );
}

function HRDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api.get("dashboard/hr/")
      .then((response) => {
        if (active) setData(response.data);
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.data?.detail ||
            "Unable to load the HR dashboard."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="hr-dashboard-state">Loading HR dashboard…</div>;
  }

  if (error) {
    return <div className="hr-dashboard-error">{error}</div>;
  }

  const employees = data?.employees || {};
  const attendance = data?.attendance_today || {};
  const payroll = data?.payroll || {};
  const events = data?.upcoming_events || [];

  const attendanceTotal =
    Number(attendance.present || 0) +
    Number(attendance.late || 0) +
    Number(attendance.half_day || 0);

  const attendanceRate = employees.active
    ? Math.round((attendanceTotal / Number(employees.active)) * 100)
    : 0;

  const money = (value) =>
    Number(value || 0).toLocaleString(undefined, {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    });

  return (
    <div className="hr-dashboard">
      <div className="hr-dashboard-heading">
        <div>
          <span className="hr-eyebrow">PEOPLE OPERATIONS</span>
          <h1>HR Dashboard</h1>
          <p>Employee activity and workforce overview for today.</p>
        </div>
        <div className="hr-date">
          <span>Today</span>
          <strong>{formatDate(data?.date)}</strong>
        </div>
      </div>

      <section className="hr-stat-grid">
        <article className="hr-stat-card">
          <span className="hr-stat-icon"><Users size={19} aria-hidden="true" /></span>
          <span className="hr-stat-label">Total employees</span>
          <strong>{employees.total ?? 0}</strong>
          <small>{employees.active ?? 0} active employees</small>
        </article>

        <article className="hr-stat-card">
          <span className="hr-stat-icon"><Clock size={19} aria-hidden="true" /></span>
          <span className="hr-stat-label">Attendance today</span>
          <strong>{attendanceRate}%</strong>
          <small>
            {attendance.present ?? 0} present · {attendance.late ?? 0} late
          </small>
        </article>

        <article className="hr-stat-card">
          <span className="hr-stat-icon"><Umbrella size={19} aria-hidden="true" /></span>
          <span className="hr-stat-label">Pending leave requests</span>
          <strong>{data?.pending_leave_requests ?? 0}</strong>
          <Link to="/leave">Review leave requests →</Link>
        </article>

        <article className="hr-stat-card">
          <span className="hr-stat-icon"><Wallet size={19} aria-hidden="true" /></span>
          <span className="hr-stat-label">Payroll this month</span>
          <strong className="hr-stat-money">
            {money(payroll.net_total)}
          </strong>
          <small>{payroll.records ?? 0} payroll records</small>
        </article>
      </section>

      <section className="hr-content-grid">
        <article className="hr-panel">
          <div className="hr-panel-heading">
            <div>
              <span className="hr-eyebrow">THE PEOPLE CALENDAR</span>
              <h2>Upcoming birthdays & anniversaries</h2>
            </div>
            <span className="hr-count">{events.length}</span>
          </div>

          {events.length === 0 ? (
            <div className="hr-empty">
              <span><PartyPopper size={24} aria-hidden="true" /></span>
              <p>No birthdays or work anniversaries in the next 30 days.</p>
            </div>
          ) : (
            <div className="hr-event-list">
              {events.map((event) => (
                <div
                  className="hr-event"
                  key={`${event.type}-${event.employee_id}-${event.date}`}
                >
                  <div className="hr-event-icon">
                    {event.type === "BIRTHDAY"
                      ? <Cake size={19} aria-hidden="true" />
                      : <Trophy size={19} aria-hidden="true" />}
                  </div>
                  <div className="hr-event-details">
                    <strong>{event.employee_name}</strong>
                    <span>
                      {event.type === "BIRTHDAY"
                        ? "Birthday"
                        : `${event.years}-year work anniversary`}
                    </span>
                  </div>
                  <div className="hr-event-date">
                    <strong>
                      {event.days_until === 0
                        ? "Today"
                        : event.days_until === 1
                        ? "Tomorrow"
                        : formatDate(event.date)}
                    </strong>
                    {event.days_until > 1 && (
                      <span>In {event.days_until} days</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="hr-panel">
          <div className="hr-panel-heading">
            <div>
              <span className="hr-eyebrow">QUICK ACCESS</span>
              <h2>HR workspace</h2>
            </div>
          </div>

          <div className="hr-quick-links">
            <Link to="/employees" className="hr-quick-link">
              <span><Users size={18} aria-hidden="true" /></span>
              <div>
                <strong>Employees</strong>
                <small>Profiles and employment details</small>
              </div>
              <span className="hr-link-arrow"><ArrowRight size={16} aria-hidden="true" /></span>
            </Link>

            <Link to="/attendance-management" className="hr-quick-link">
              <span><CalendarDays size={18} aria-hidden="true" /></span>
              <div>
                <strong>Attendance management</strong>
                <small>Review daily attendance</small>
              </div>
              <span className="hr-link-arrow"><ArrowRight size={16} aria-hidden="true" /></span>
            </Link>

            <Link to="/leave" className="hr-quick-link">
              <span><Leaf size={18} aria-hidden="true" /></span>
              <div>
                <strong>Leave management</strong>
                <small>Review leave requests</small>
              </div>
              <span className="hr-link-arrow"><ArrowRight size={16} aria-hidden="true" /></span>
            </Link>

            <Link to="/reports" className="hr-quick-link">
              <span><BarChart3 size={18} aria-hidden="true" /></span>
              <div>
                <strong>Reports</strong>
                <small>Workforce and payroll insights</small>
              </div>
              <span className="hr-link-arrow"><ArrowRight size={16} aria-hidden="true" /></span>
            </Link>
          </div>
        </article>
      </section>

      <UpcomingEvents />

      <section className="hr-panel hr-payroll-panel">
        <div className="hr-panel-heading">
          <div>
            <span className="hr-eyebrow">PAYROLL SNAPSHOT</span>
            <h2>Current month</h2>
          </div>
          <Link to="/payroll" className="hr-text-link">Open payroll →</Link>
        </div>

        <div className="hr-payroll-grid">
          <div>
            <span>Gross payroll</span>
            <strong>{money(payroll.gross_total)}</strong>
          </div>
          <div>
            <span>Deductions</span>
            <strong>{money(payroll.deductions_total)}</strong>
          </div>
          <div>
            <span>Net payroll</span>
            <strong>{money(payroll.net_total)}</strong>
          </div>
          <div>
            <span>Paid records</span>
            <strong>{payroll.paid ?? 0}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}

export default HRDashboard;
