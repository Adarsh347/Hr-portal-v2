import { useEffect, useState } from "react";
import api from "../services/api";

function Payroll() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPayslip, setSelectedPayslip] = useState(null);

  useEffect(() => {
    const loadPayroll = async () => {
      try {
        const response = await api.get("payroll/my/");
        setRecords(response.data);
      } catch (err) {
        console.error("Payroll error:", err);

        setError(
          err.response?.data?.message ||
            err.response?.data?.detail ||
            "Unable to load payroll information."
        );
      } finally {
        setLoading(false);
      }
    };

    loadPayroll();
  }, []);

  const viewPayslip = async (id) => {
    try {
      const response = await api.get(`payroll/my/${id}/payslip/`);
      setSelectedPayslip(response.data);
    } catch (err) {
      console.error("Payslip error:", err);

      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to load payslip."
      );
    }
  };

  if (loading) {
    return <p>Loading payroll...</p>;
  }

  return (
    <div>
      <div className="dashboard-header">
        <div>
          <h2>Payroll</h2>
          <p>View your salary records and payslips.</p>
        </div>
      </div>

      {error && <div className="dashboard-error">{error}</div>}

      {records.length === 0 ? (
        <div className="dashboard-card">
          <p>No payroll records found.</p>
        </div>
      ) : (
        <div className="dashboard-card">
          <div className="card-header">
            <h3>Salary History</h3>
          </div>

          <div className="table-wrapper">
            <table className="attendance-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Gross Salary</th>
                  <th>Deductions</th>
                  <th>Net Salary</th>
                  <th>Status</th>
                  <th>Payment Date</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>
                      {record.month}/{record.year}
                    </td>

                    <td>₹{record.gross_salary}</td>

                    <td>₹{record.total_deductions}</td>

                    <td>
                      <strong>₹{record.net_salary}</strong>
                    </td>

                    <td>{record.status}</td>

                    <td>{record.payment_date || "-"}</td>

                    <td>
                      <button
                        className="view-button"
                        onClick={() => viewPayslip(record.id)}
                      >
                        View Payslip
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedPayslip && (
        <div className="payslip-card">
          <div className="payslip-header">
            <div>
              <h3>Payslip</h3>
              <p>
                {selectedPayslip.pay_period.month}/
                {selectedPayslip.pay_period.year}
              </p>
            </div>

            <button
              className="close-button"
              onClick={() => setSelectedPayslip(null)}
            >
              Close
            </button>
          </div>

          <div className="employee-payslip-info">
            <div>
              <span>Employee</span>
              <strong>{selectedPayslip.employee.name}</strong>
            </div>

            <div>
              <span>Employee Code</span>
              <strong>{selectedPayslip.employee.employee_code}</strong>
            </div>
          </div>

          <div className="payslip-sections">
            <div>
              <h4>Earnings</h4>

              <PayslipRow
                label="Basic Salary"
                value={selectedPayslip.earnings.basic_salary}
              />

              <PayslipRow
                label="HRA"
                value={selectedPayslip.earnings.hra}
              />

              <PayslipRow
                label="Transport Allowance"
                value={selectedPayslip.earnings.transport_allowance}
              />

              <PayslipRow
                label="Other Allowances"
                value={selectedPayslip.earnings.other_allowances}
              />

              <PayslipRow
                label="Gross Salary"
                value={selectedPayslip.earnings.gross_salary}
                total
              />
            </div>

            <div>
              <h4>Deductions</h4>

              <PayslipRow
                label="Provident Fund"
                value={selectedPayslip.deductions.provident_fund}
              />

              <PayslipRow
                label="Professional Tax"
                value={selectedPayslip.deductions.professional_tax}
              />

              <PayslipRow
                label="Other Deductions"
                value={selectedPayslip.deductions.other_deductions}
              />

              <PayslipRow
                label="Total Deductions"
                value={selectedPayslip.deductions.total_deductions}
                total
              />
            </div>
          </div>

          <div className="net-pay">
            <span>Net Pay</span>
            <strong>₹{selectedPayslip.net_pay}</strong>
          </div>
        </div>
      )}
    </div>
  );
}

function PayslipRow({ label, value, total }) {
  return (
    <div className={`payslip-row ${total ? "payslip-total" : ""}`}>
      <span>{label}</span>
      <strong>₹{value}</strong>
    </div>
  );
}

export default Payroll;