import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Pencil } from "lucide-react";
import api from "../services/api";

function EmployeeDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadEmployee = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await api.get(`employees/${id}/`);
        setEmployee(response.data);
      } catch (err) {
        console.error("Employee details error:", err);

        setError(
          err.response?.data?.detail ||
            "Unable to load employee details."
        );
      } finally {
        setLoading(false);
      }
    };

    loadEmployee();
  }, [id]);

  if (loading) {
    return <p>Loading employee...</p>;
  }

  if (error) {
    return (
      <div>
        <button
          className="secondary-button"
          onClick={() => navigate("/employees")}
        >
          ← Back to Employees
        </button>

        <div className="dashboard-error">
          {error}
        </div>
      </div>
    );
  }

  if (!employee) {
    return <p>Employee not found.</p>;
  }

  const fullName =
    `${employee.first_name || ""} ${employee.last_name || ""}`.trim();

  return (
    <div>
      <div className="dashboard-header">
        <div>
          <button
            className="back-button"
            onClick={() => navigate("/employees")}
          >
            ← Employees
          </button>

          <h2>{fullName}</h2>
          <p>{employee.employee_code}</p>
        </div>

        <button
          className="primary-button"
          onClick={() => navigate(`/employees/${employee.id}/edit`)}
        >
          <Pencil size={14} aria-hidden="true" /> Edit Employee
        </button>
      </div>

      <div className="employee-profile-grid">
        <div className="dashboard-card">
          <div className="card-header">
            <h3>Personal Information</h3>
          </div>

          <div className="employee-info-list">
            <div>
              <span>Name</span>
              <strong>{fullName || "-"}</strong>
            </div>

            <div>
              <span>Email</span>
              <strong>{employee.user_email || "-"}</strong>
            </div>

            <div>
              <span>Phone</span>
              <strong>{employee.phone || "-"}</strong>
            </div>

            <div>
              <span>Employee Code</span>
              <strong>{employee.employee_code || "-"}</strong>
            </div>
          </div>
        </div>

        <div className="dashboard-card">
          <div className="card-header">
            <h3>Employment Information</h3>
          </div>

          <div className="employee-info-list">
            <div>
              <span>Department</span>
              <strong>
                {employee.department_name ||
                  employee.department ||
                  "-"}
              </strong>
            </div>

            <div>
              <span>Designation</span>
              <strong>
                {employee.designation_name ||
                  employee.designation ||
                  "-"}
              </strong>
            </div>

            <div>
              <span>Location</span>
              <strong>
                {employee.location_name ||
                  employee.location ||
                  "-"}
              </strong>
            </div>

            <div>
              <span>Employment Type</span>
              <strong>{employee.employment_type || "-"}</strong>
            </div>

            <div>
              <span>Hire Date</span>
              <strong>{employee.hire_date || "-"}</strong>
            </div>

            <div>
              <span>Status</span>
              <span
                className={
                  employee.employment_status === "ACTIVE"
                    ? "status-badge status-active"
                    : "status-badge status-inactive"
                }
              >
                {employee.employment_status}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default EmployeeDetails;