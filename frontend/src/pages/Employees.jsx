import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../services/api";

const initialForm = {
  employee_code: "",
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  department: "",
  designation: "",
  location: "",
  hire_date: "",
  employment_type: "FULL_TIME",
  password: "",
};

function Employees() {
    const navigate = useNavigate();
    const { id } = useParams();
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [locations, setLocations] = useState([]);

  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState(initialForm);

  const loadEmployees = async () => {
    const response = await api.get("employees/");
    setEmployees(response.data.results || response.data);
  };

  const loadOrganizationData = async () => {
    const [departmentResponse, designationResponse, locationResponse] =
      await Promise.all([
        api.get("organization/departments/"),
        api.get("organization/designations/"),
        api.get("organization/locations/"),
      ]);

    setDepartments(departmentResponse.data);
    setDesignations(designationResponse.data);
    setLocations(locationResponse.data);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      await Promise.all([
        loadEmployees(),
        loadOrganizationData(),
      ]);
    } catch (err) {
      console.error("Employees page error:", err);

      setError(
        err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to load employee data."
      );
    } finally {
      setLoading(false);
    }
  };

    useEffect(() => {
      loadData();
    }, []);
    
    useEffect(() => {
      if (id) {
        handleEdit(id);
      }
    }, [id]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };


  const handleEdit = async (employeeId) => {
      try {
        setError("");
        setSuccess("");

        const response = await api.get(`employees/${employeeId}/`);
        const employee = response.data;

        setForm({
          employee_code: employee.employee_code || "",
          first_name: employee.first_name || "",
          last_name: employee.last_name || "",
          email: employee.user_email || "",
          phone: employee.phone || "",
          department: employee.department || "",
          designation: employee.designation || "",
          location: employee.location || "",
          hire_date: employee.hire_date || "",
          employment_type: employee.employment_type || "FULL_TIME",
          password: "",
        });

        setEditingId(employeeId);
        setShowForm(true);
      } catch (err) {
        console.error("Load employee error:", err);

        setError(
          err.response?.data?.detail ||
            "Unable to load employee details."
        );
      }
    };

    const handleStatusChange = async (employee) => {
      const newStatus =
        employee.employment_status === "ACTIVE"
          ? "INACTIVE"
          : "ACTIVE";

      try {
        setError("");

        await api.patch(`employees/${employee.id}/status/`, {
          employment_status: newStatus,
        });

        setEmployees((currentEmployees) =>
          currentEmployees.map((item) =>
            item.id === employee.id
              ? {
                  ...item,
                  employment_status: newStatus,
                }
              : item
          )
        );
      } catch (err) {
        console.error("Status update error:", err);

        setError(
          err.response?.data?.detail ||
            "Unable to update employee status."
        );
      }
    };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
          ...form,
          department: Number(form.department),
          designation: Number(form.designation),
          location: Number(form.location),
        };

        if (!payload.password) {
          delete payload.password;
        }

        if (editingId) {
          await api.patch(`employees/${editingId}/`, payload);
          setSuccess("Employee updated successfully.");
        } else {
          await api.post("employees/", payload);
          setSuccess("Employee created successfully.");
        }

      setSuccess("Employee created successfully.");
      setForm(initialForm);
      setEditingId(null);
      setShowForm(false);

      await loadEmployees();
    } catch (err) {
      console.error("Create employee error:", err);

      const data = err.response?.data;

      if (typeof data === "object" && data !== null) {
        const messages = Object.entries(data)
          .map(([field, value]) => {
            const message = Array.isArray(value)
              ? value.join(", ")
              : String(value);

            return `${field}: ${message}`;
          })
          .join(" | ");

        setError(messages || "Unable to create employee.");
      } else {
        setError("Unable to create employee.");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p>Loading employees...</p>;
  }

  return (
    <div>
      <div className="dashboard-header">
        <div>
          <h2>Employees</h2>
          <p>Manage employees in your organization.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => {
            setShowForm((current) => !current);
            setError("");
            setSuccess("");
          }}
        >
          {showForm ? "✕ Cancel" : "+ Add Employee"}
        </button>
      </div>

      {success && (
        <div className="dashboard-success">
          {success}
        </div>
      )}

      {error && (
        <div className="dashboard-error">
          {error}
        </div>
      )}

      {showForm && (
        <div className="dashboard-card employee-form-card">
          <div className="card-header">
            <h3>{editingId ? "Edit Employee" : "Add New Employee"}</h3>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="form-group">
                <label>Employee Code</label>
                <input
                  name="employee_code"
                  value={form.employee_code}
                  onChange={handleChange}
                  placeholder="EMP003"
                  required
                />
              </div>

              <div className="form-group">
                <label>First Name</label>
                <input
                  name="first_name"
                  value={form.first_name}
                  onChange={handleChange}
                  placeholder="First name"
                  required
                />
              </div>

              <div className="form-group">
                <label>Last Name</label>
                <input
                  name="last_name"
                  value={form.last_name}
                  onChange={handleChange}
                  placeholder="Last name"
                  required
                />
              </div>

              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="employee@example.com"
                  required
                />
              </div>

              <div className="form-group">
                <label>Phone</label>
                <input
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="9876543210"
                />
              </div>

              <div className="form-group">
                <label>Department</label>
                <select
                  name="department"
                  value={form.department}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select department</option>

                  {departments.map((department) => (
                    <option
                      key={department.id}
                      value={department.id}
                    >
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Designation</label>
                <select
                  name="designation"
                  value={form.designation}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select designation</option>

                  {designations.map((designation) => (
                    <option
                      key={designation.id}
                      value={designation.id}
                    >
                      {designation.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Location</label>
                <select
                  name="location"
                  value={form.location}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select location</option>

                  {locations.map((location) => (
                    <option
                      key={location.id}
                      value={location.id}
                    >
                      {location.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Hire Date</label>
                <input
                  type="date"
                  name="hire_date"
                  value={form.hire_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label>Employment Type</label>
                <select
                  name="employment_type"
                  value={form.employment_type}
                  onChange={handleChange}
                >
                  <option value="FULL_TIME">Full Time</option>
                  <option value="PART_TIME">Part Time</option>
                  <option value="CONTRACT">Contract</option>
                  <option value="INTERN">Intern</option>
                </select>
              </div>

              <div className="form-group">
                <label>Temporary Password</label>
                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Temporary password"
                  required
                />
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving? "Saving...": editingId? "Update Employee": "Create Employee"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="dashboard-card">
        <div className="card-header">
          <h3>Employee Directory</h3>
        </div>

        {employees.length === 0 ? (
          <p>No employees found.</p>
        ) : (
          <div className="table-wrapper">
            <table className="attendance-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Code</th>
                  <th>Department</th>
                  <th>Designation</th>
                  <th>Location</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {employees.map((employee) => (
                  <tr key={employee.id}>
                    <td>
                      <button
                        className="employee-name-button"
                        onClick={() => navigate(`/employees/${employee.id}`)}
                      >
                        {employee.first_name} {employee.last_name}
                      </button>
                    </td>

                    <td>{employee.employee_code}</td>

                    <td>
                      {employee.department_name ||
                        employee.department ||
                        "-"}
                    </td>

                    <td>
                      {employee.designation_name ||
                        employee.designation ||
                        "-"}
                    </td>

                    <td>
                      {employee.location_name ||
                        employee.location ||
                        "-"}
                    </td>

                    <td>
                      <button
                        className={
                          employee.employment_status === "ACTIVE"
                            ? "status-button status-active"
                            : "status-button status-inactive"
                        }
                        onClick={() => handleStatusChange(employee)}
                      >
                        {employee.employment_status}
                      </button>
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

export default Employees;