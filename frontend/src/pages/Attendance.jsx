import { useEffect, useState } from "react";
import api from "../services/api";

function Attendance() {
  const [today, setToday] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadAttendance = async () => {
    try {
      setLoading(true);
      setError("");

      const [todayResponse, historyResponse] =
        await Promise.all([
          api.get("attendance/today/"),
          api.get("attendance/history/"),
        ]);

      setToday(todayResponse.data);
      setHistory(historyResponse.data);
    } catch (err) {
      console.error("Attendance error:", err);

      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to load attendance."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendance();
  }, []);

  const handleCheckIn = async () => {
    try {
      setActionLoading(true);
      setMessage("");
      setError("");

      await api.post("attendance/check-in/");

      setMessage("Check-in successful.");

      await loadAttendance();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to check in."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    try {
      setActionLoading(true);
      setMessage("");
      setError("");

      await api.post("attendance/check-out/");

      setMessage("Check-out successful.");

      await loadAttendance();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to check out."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case "PRESENT":
        return "attendance-status present";

      case "ABSENT":
        return "attendance-status absent";

      case "LATE":
        return "attendance-status late";

      case "HALF_DAY":
        return "attendance-status half-day";

      case "ON_LEAVE":
        return "attendance-status on-leave";

      default:
        return "attendance-status";
    }
  };

  const formatDate = (date) => {
    if (!date) {
      return "-";
    }

    const parsedDate = new Date(`${date}T00:00:00`);

    if (Number.isNaN(parsedDate.getTime())) {
      return date;
    }

    return parsedDate.toLocaleDateString(
      undefined,
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  };

  if (loading) {
    return <p>Loading attendance...</p>;
  }

  const hasCheckedIn = Boolean(today?.check_in);
  const hasCheckedOut = Boolean(today?.check_out);

  const todayStatus =
    today?.status || "NOT_MARKED";

  return (
    <div className="attendance-page">
      {/* Page Header */}
      <div className="dashboard-header">
        <div>
          <h2>Attendance</h2>

          <p>
            Track your daily attendance and
            working hours.
          </p>
        </div>
      </div>

      {/* Messages */}
      {message && (
        <div className="success-message">
          {message}
        </div>
      )}

      {error && (
        <div className="dashboard-error">
          {error}
        </div>
      )}

      {/* Today's Attendance */}
      <div className="attendance-card">
        <div>
          <span className="attendance-label">
            Today's Status
          </span>

          <h3>
            {today?.status || "Not marked"}
          </h3>

          <p>
            {formatDate(today?.date)}
          </p>
        </div>

        <div className="attendance-actions">
          <button
            type="button"
            className="check-in-button"
            onClick={handleCheckIn}
            disabled={
              actionLoading || hasCheckedIn
            }
          >
            {actionLoading
              ? "Processing..."
              : hasCheckedIn
              ? "✓ Checked In"
              : "Check In"}
          </button>

          <button
            type="button"
            className="check-out-button"
            onClick={handleCheckOut}
            disabled={
              actionLoading ||
              !hasCheckedIn ||
              hasCheckedOut
            }
          >
            {actionLoading
              ? "Processing..."
              : hasCheckedOut
              ? "✓ Checked Out"
              : "Check Out"}
          </button>
        </div>
      </div>

      {/* Today's Summary */}
      <div className="attendance-summary">
        <div className="summary-card">
          <span>Check In</span>

          <strong>
            {today?.check_in || "-"}
          </strong>
        </div>

        <div className="summary-card">
          <span>Check Out</span>

          <strong>
            {today?.check_out || "-"}
          </strong>
        </div>

        <div className="summary-card">
          <span>Working Hours</span>

          <strong>
            {today?.working_hours || "-"}
          </strong>
        </div>

        <div className="summary-card">
          <span>Status</span>

          <strong className={getStatusClass(
            todayStatus
          )}>
            {today?.status || "Not marked"}
          </strong>
        </div>
      </div>

      {/* Attendance History */}
      <div className="dashboard-card">
        <div className="card-header">
          <h3>Attendance History</h3>
        </div>

        {history.length === 0 ? (
          <p>
            No attendance records found.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="attendance-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Working Hours</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {history.map((record) => (
                  <tr key={record.id}>
                    <td>
                      {formatDate(record.date)}
                    </td>

                    <td>
                      {record.check_in || "-"}
                    </td>

                    <td>
                      {record.check_out || "-"}
                    </td>

                    <td>
                      {record.working_hours || "-"}
                    </td>

                    <td>
                      <span
                        className={getStatusClass(
                          record.status
                        )}
                      >
                        {record.status ||
                          "Not marked"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default Attendance;