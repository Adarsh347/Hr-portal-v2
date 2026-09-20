import { useEffect, useState } from "react";
import api from "../services/api";

function Reports() {
  const [attendanceReport, setAttendanceReport] = useState(null);
  const [payrollReport, setPayrollReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadReports = async () => {
      try {
        setLoading(true);
        setError("");

        const [attendanceResponse, payrollResponse] =
          await Promise.all([
            api.get("dashboard/reports/attendance/"),
            api.get("dashboard/reports/payroll/"),
          ]);

        setAttendanceReport(attendanceResponse.data);
        setPayrollReport(payrollResponse.data);
      } catch (err) {
        console.error("Reports error:", err);

        setError(
          err.response?.data?.detail ||
            "Unable to load reports."
        );
      } finally {
        setLoading(false);
      }
    };

    loadReports();
  }, []);

  if (loading) {
    return <p>Loading reports...</p>;
  }

  if (error) {
    return <div className="dashboard-error">{error}</div>;
  }

  return (
    <div>
      <div className="dashboard-header">
        <div>
          <h2>Reports</h2>
          <p>Attendance and payroll overview.</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="dashboard-card">
          <span>Total Employees</span>
          <strong>
            {attendanceReport?.employees?.length || 0}
          </strong>
        </div>

        <div className="dashboard-card">
          <span>Total Gross Payroll</span>
          <strong>
            ₹
            {payrollReport?.employees
              ?.reduce(
                (total, employee) =>
                  total + Number(employee.gross_salary || 0),
                0
              )
              .toFixed(2)}
          </strong>
        </div>
          
        <div className="dashboard-card">
          <span>Total Deductions</span>
          <strong>
            ₹
            {payrollReport?.employees
              ?.reduce(
                (total, employee) =>
                  total + Number(employee.total_deductions || 0),
                0
              )
              .toFixed(2)}
          </strong>
        </div>
          
        <div className="dashboard-card">
          <span>Total Net Payroll</span>
          <strong>
            ₹
            {payrollReport?.employees
              ?.reduce(
                (total, employee) =>
                  total + Number(employee.net_salary || 0),
                0
              )
              .toFixed(2)}
          </strong>
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <h3>Attendance Report</h3>
        </div>

        <div className="table-wrapper">
          <table className="attendance-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Present</th>
                <th>Absent</th>
                <th>Half Day</th>
                <th>Late</th>
                <th>Total Records</th>
              </tr>
            </thead>

            <tbody>
              {attendanceReport?.employees?.map((employee) => (
                <tr key={employee.employee_id}>
                  <td>{employee.employee_name}</td>
                  <td>{employee.present_days}</td>
                  <td>{employee.absent_days}</td>
                  <td>{employee.half_day}</td>
                  <td>{employee.late_days}</td>
                  <td>{employee.total_records}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <h3>Payroll Report</h3>
        </div>

        <div className="table-wrapper">
          <table className="attendance-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Gross Salary</th>
                <th>Deductions</th>
                <th>Net Salary</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {payrollReport?.employees?.map((employee) => (
                <tr key={employee.employee_id}>
                  <td>{employee.employee_name}</td>
                  <td>₹{employee.gross_salary}</td>
                  <td>₹{employee.total_deductions}</td>
                  <td>₹{employee.net_salary}</td>
                  <td>{employee.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Reports;