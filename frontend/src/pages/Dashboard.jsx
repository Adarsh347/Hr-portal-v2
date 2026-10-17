import { useEffect, useState } from "react";
import { Clock, Umbrella, Wallet, UserRound } from "lucide-react";
import api from "../services/api";
import UpcomingEvents from "../components/UpcomingEvents";

function Dashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const response = await api.get("dashboard/my/");
        setDashboard(response.data);
      } catch (err) {
        console.error("Dashboard error:", err);
        setError(
          err.response?.data?.message ||
            err.response?.data?.detail ||
            "Unable to load dashboard."
        );
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, []);

  if (loading) {
    return <p>Loading dashboard...</p>;
  }

  if (error) {
    return <div className="dashboard-error">{error}</div>;
  }

  const employee = dashboard?.employee;
  const attendance = dashboard?.attendance_today;
  const payroll = dashboard?.latest_payroll;

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <div>
          <h2>Dashboard</h2>
          <p>Here's an overview of your work information.</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-icon"><Clock size={18} aria-hidden="true" /></span>
          <div>
            <p>Today's Attendance</p>
            <h3>
              {attendance?.status || "Not marked"}
            </h3>
          </div>
        </div>

        <div className="stat-card">
          <span className="stat-icon"><Umbrella size={18} aria-hidden="true" /></span>
          <div>
            <p>Leave Requests</p>
            <h3>{dashboard?.recent_leave_requests?.length || 0}</h3>
          </div>
        </div>

        <div className="stat-card">
          <span className="stat-icon"><Wallet size={18} aria-hidden="true" /></span>
          <div>
            <p>Latest Net Salary</p>
            <h3>
              ₹{payroll?.net_salary || "0.00"}
            </h3>
          </div>
        </div>

        <div className="stat-card">
          <span className="stat-icon"><UserRound size={18} aria-hidden="true" /></span>
          <div>
            <p>Employment Status</p>
            <h3>{employee?.employment_status || "-"}</h3>
          </div>
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-card">
          <div className="card-header">
            <h3>Employee Information</h3>
          </div>

          <div className="info-grid">
            <div>
              <span>Employee Code</span>
              <strong>{employee?.employee_code}</strong>
            </div>

            <div>
              <span>Department</span>
              <strong>{employee?.department}</strong>
            </div>

            <div>
              <span>Designation</span>
              <strong>{employee?.designation}</strong>
            </div>

            <div>
              <span>Location</span>
              <strong>{employee?.location}</strong>
            </div>

            <div>
              <span>Employment Type</span>
              <strong>{employee?.employment_type}</strong>
            </div>

            <div>
              <span>Hire Date</span>
              <strong>{employee?.hire_date}</strong>
            </div>
          </div>
        </div>

        <div className="dashboard-card">
          <div className="card-header">
            <h3>Latest Payroll</h3>
          </div>

          {payroll ? (
            <div className="payroll-summary">
              <div>
                <span>Pay Period</span>
                <strong>
                  {payroll.month}/{payroll.year}
                </strong>
              </div>

              <div>
                <span>Gross Salary</span>
                <strong>₹{payroll.gross_salary}</strong>
              </div>

              <div>
                <span>Deductions</span>
                <strong>₹{payroll.total_deductions}</strong>
              </div>

              <div>
                <span>Net Salary</span>
                <strong>₹{payroll.net_salary}</strong>
              </div>

              <div>
                <span>Status</span>
                <strong>{payroll.status}</strong>
              </div>
            </div>
          ) : (
            <p>No payroll record available.</p>
          )}
        </div>
      </div>

      <UpcomingEvents />
    </div>
  );
}

export default Dashboard;