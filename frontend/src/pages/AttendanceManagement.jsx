import { useEffect, useState } from "react";
import { Pencil, Save } from "lucide-react";
import api from "../services/api";

function AttendanceManagement() {
  const currentDate = new Date();

  const [employees, setEmployees] = useState([]);
  const [records, setRecords] = useState([]);
  const [summaries, setSummaries] = useState([]);

  const [year, setYear] = useState(currentDate.getFullYear());
  const [month, setMonth] = useState(currentDate.getMonth() + 1);
  const [employee, setEmployee] = useState("");

  const [manageEmployee, setManageEmployee] = useState("");
  const [manageDate, setManageDate] = useState("");
  const [manageStatus, setManageStatus] = useState("PRESENT");
  const [manageNotes, setManageNotes] = useState("");

  const [editingRecord, setEditingRecord] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadEmployees = async () => {
    try {
      const response = await api.get("employees/");
      setEmployees(response.data);
    } catch (err) {
      console.error("Employee loading error:", err);
    }
  };

  const loadAttendance = async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        year: String(year),
        month: String(month),
      });

      if (employee) {
        params.append("employee", employee);
      }

      const [recordsResponse, summaryResponse] = await Promise.all([
        api.get(`attendance/admin/?${params.toString()}`),
        api.get(`attendance/admin/summary/?${params.toString()}`),
      ]);

      setRecords(recordsResponse.data);
      setSummaries(summaryResponse.data);
    } catch (err) {
      console.error("Attendance management error:", err);

      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to load attendance data."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEmployees();
  }, []);

  useEffect(() => {
    loadAttendance();
  }, [year, month, employee]);

  const clearMessages = () => {
    setMessage("");
    setError("");
  };

  const resetManageForm = () => {
    setManageEmployee("");
    setManageDate("");
    setManageStatus("PRESENT");
    setManageNotes("");
    setEditingRecord(null);
  };

  const handleManageAttendance = async (event) => {
    event.preventDefault();

    setSaving(true);
    clearMessages();

    if (!manageEmployee) {
      setError("Please select an employee.");
      setSaving(false);
      return;
    }

    if (!manageDate) {
      setError("Please select a date.");
      setSaving(false);
      return;
    }

    try {
      await api.post("attendance/admin/manage/", {
        employee: Number(manageEmployee),
        date: manageDate,
        status: manageStatus,
        notes: manageNotes,
      });

      setMessage(
        editingRecord
          ? "Attendance record updated successfully."
          : "Attendance record saved successfully."
      );

      resetManageForm();

      await loadAttendance();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to save attendance."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (record) => {
    clearMessages();

    setEditingRecord(record);
    setManageEmployee(String(record.employee));
    setManageDate(record.date || "");
    setManageStatus(record.status || "PRESENT");
    setManageNotes(record.notes || "");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const handleCancelEdit = () => {
    clearMessages();
    resetManageForm();
  };

  const formatDate = (date) => {
    if (!date) {
      return "-";
    }

    const parsedDate = new Date(`${date}T00:00:00`);

    if (Number.isNaN(parsedDate.getTime())) {
      return date;
    }

    return parsedDate.toLocaleDateString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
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

  const getStatusLabel = (status) => {
    switch (status) {
      case "PRESENT":
        return "Present";

      case "ABSENT":
        return "Absent";

      case "LATE":
        return "Late";

      case "HALF_DAY":
        return "Half Day";

      case "ON_LEAVE":
        return "On Leave";

      default:
        return status || "-";
    }
  };

  if (loading) {
    return <p>Loading attendance management...</p>;
  }

  return (
    <div className="attendance-page">
      <div className="dashboard-header">
        <div>
          <h2>Attendance Management</h2>
          <p>View and manage employee attendance.</p>
        </div>
      </div>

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

      {/* Filters */}
      <div className="dashboard-card">
        <div className="card-header">
          <h3>Attendance Filters</h3>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Year</label>

            <input
              type="number"
              value={year}
              onChange={(event) =>
                setYear(Number(event.target.value))
              }
            />
          </div>

          <div className="form-group">
            <label>Month</label>

            <select
              value={month}
              onChange={(event) =>
                setMonth(Number(event.target.value))
              }
            >
              <option value={1}>January</option>
              <option value={2}>February</option>
              <option value={3}>March</option>
              <option value={4}>April</option>
              <option value={5}>May</option>
              <option value={6}>June</option>
              <option value={7}>July</option>
              <option value={8}>August</option>
              <option value={9}>September</option>
              <option value={10}>October</option>
              <option value={11}>November</option>
              <option value={12}>December</option>
            </select>
          </div>

          <div className="form-group">
            <label>Employee</label>

            <select
              value={employee}
              onChange={(event) =>
                setEmployee(event.target.value)
              }
            >
              <option value="">All Employees</option>

              {employees.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.employee_code} - {item.first_name}{" "}
                  {item.last_name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Monthly Summary */}
      <div className="dashboard-card">
        <div className="card-header">
          <h3>Monthly Summary</h3>
        </div>

        {summaries.length === 0 ? (
          <p>No summary data available.</p>
        ) : (
          <div className="table-wrapper">
            <table className="attendance-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Present</th>
                  <th>Absent</th>
                  <th>Leave</th>
                  <th>Late</th>
                  <th>Half Day</th>
                  <th>Working Hours</th>
                </tr>
              </thead>

              <tbody>
                {summaries.map((summary) => (
                  <tr key={summary.employee}>
                    <td>
                      <strong>{summary.employee_code}</strong>
                      <br />
                      {summary.employee_name}
                    </td>

                    <td>{summary.present_days}</td>
                    <td>{summary.absent_days}</td>
                    <td>{summary.leave_days}</td>
                    <td>{summary.late_days}</td>
                    <td>{summary.half_days}</td>

                    <td>
                      {summary.total_working_hours}h{" "}
                      {summary.total_working_minutes}m
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Attendance Records */}
      <div className="dashboard-card">
        <div className="card-header">
          <h3>Attendance Records</h3>
        </div>

        {records.length === 0 ? (
          <p>No attendance records found.</p>
        ) : (
          <div className="table-wrapper">
            <table className="attendance-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Employee</th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Working Hours</th>
                  <th>Status</th>
                  <th>Notes</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {records.map((record) => {
                  const recordEmployee = employees.find(
                    (item) => Number(item.id) === Number(record.employee)
                  );

                  return (
                    <tr key={record.id}>
                      <td>{formatDate(record.date)}</td>

                      <td>
                        {recordEmployee ? (
                          <>
                            <strong>
                              {recordEmployee.employee_code}
                            </strong>
                            <br />
                            {recordEmployee.first_name}{" "}
                            {recordEmployee.last_name}
                          </>
                        ) : (
                          record.employee
                        )}
                      </td>

                      <td>{record.check_in || "-"}</td>
                      <td>{record.check_out || "-"}</td>
                      <td>{record.working_hours || "-"}</td>

                      <td>
                        <span
                          className={getStatusClass(record.status)}
                        >
                          {getStatusLabel(record.status)}
                        </span>
                      </td>

                      <td>{record.notes || "-"}</td>

                      <td>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => handleEdit(record)}
                        >
                          <Pencil size={14} aria-hidden="true" /> Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manage / Edit Attendance */}
      <div className="dashboard-card">
        <div className="card-header">
          <div>
            <h3>
              {editingRecord
                ? "Edit Attendance"
                : "Manage Attendance"}
            </h3>

            {editingRecord && (
              <p>
                Update the selected attendance record and save
                your changes.
              </p>
            )}
          </div>
        </div>

        <form
          onSubmit={handleManageAttendance}
          className="leave-form"
        >
          <div className="form-row">
            <div className="form-group">
              <label>Employee</label>

              <select
                value={manageEmployee}
                onChange={(event) =>
                  setManageEmployee(event.target.value)
                }
                required
              >
                <option value="">Select employee</option>

                {employees.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.employee_code} - {item.first_name}{" "}
                    {item.last_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Date</label>

              <input
                type="date"
                value={manageDate}
                onChange={(event) =>
                  setManageDate(event.target.value)
                }
                required
              />
            </div>

            <div className="form-group">
              <label>Status</label>

              <select
                value={manageStatus}
                onChange={(event) =>
                  setManageStatus(event.target.value)
                }
              >
                <option value="PRESENT">Present</option>
                <option value="ABSENT">Absent</option>
                <option value="LATE">Late</option>
                <option value="HALF_DAY">Half Day</option>
                <option value="ON_LEAVE">On Leave</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Notes</label>

            <textarea
              value={manageNotes}
              onChange={(event) =>
                setManageNotes(event.target.value)
              }
              placeholder="Optional attendance notes"
              rows="3"
            />
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="submit-button"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : editingRecord
                ? <><Save size={14} aria-hidden="true" /> Save Changes</>
                : <><Save size={14} aria-hidden="true" /> Save Attendance</>}
            </button>

            {editingRecord && (
              <button
                type="button"
                className="secondary-button"
                onClick={handleCancelEdit}
                disabled={saving}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export default AttendanceManagement;
