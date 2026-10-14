import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";

function Settings() {
  const { user } = useAuth();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const handlePasswordChange = async (event) => {
    event.preventDefault();

    setPasswordMessage("");
    setPasswordError("");

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError(
        "New password must be at least 8 characters."
      );
      return;
    }

    try {
      setChangingPassword(true);

      const response = await api.post(
        "auth/change-password/",
        {
          current_password: currentPassword,
          new_password: newPassword,
        }
      );

      setPasswordMessage(response.data.detail);

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPasswordError(
        err.response?.data?.detail ||
          "Unable to change password."
      );
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div>
      <div className="dashboard-header">
        <div>
          <h2>Settings</h2>
          <p>Manage your profile and account settings.</p>
        </div>
      </div>

      <div className="settings-grid">
        {/* Profile Information */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3>Profile Information</h3>
          </div>

          <div className="employee-info-list">
            <div>
              <span>Name</span>
              <strong>{user?.name || "-"}</strong>
            </div>

            <div>
              <span>Email</span>
              <strong>{user?.email || "-"}</strong>
            </div>

            <div>
              <span>Phone</span>
              <strong>{user?.phone || "-"}</strong>
            </div>

            <div>
              <span>Employee Code</span>
              <strong>{user?.employee_code || "-"}</strong>
            </div>

            <div>
              <span>Department</span>
              <strong>{user?.department || "-"}</strong>
            </div>

            <div>
              <span>Designation</span>
              <strong>{user?.designation || "-"}</strong>
            </div>

            <div>
              <span>Location</span>
              <strong>{user?.location || "-"}</strong>
            </div>

            <div>
              <span>Employment Type</span>
              <strong>
                {user?.employment_type || "-"}
              </strong>
            </div>

            <div>
              <span>Status</span>
              <strong>
                {user?.employment_status || "-"}
              </strong>
            </div>
          </div>
        </div>

        {/* Account */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3>Account</h3>
          </div>

          <div className="settings-account">
            <p>
              Your account information is managed by the HR
              administration.
            </p>

            <div className="settings-role">
              <span>Role</span>
              <strong>
                {user?.role || "EMPLOYEE"}
              </strong>
            </div>
          </div>
        </div>

        {/* Change Password */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3 className="icon-heading"><LockKeyhole size={16} aria-hidden="true" /> Change Password</h3>
          </div>

          <form
            onSubmit={handlePasswordChange}
            className="settings-form"
          >
            <div className="form-group">
              <label>Current Password</label>

              <input
                type="password"
                value={currentPassword}
                onChange={(event) =>
                  setCurrentPassword(event.target.value)
                }
                required
              />
            </div>

            <div className="form-group">
              <label>New Password</label>

              <input
                type="password"
                value={newPassword}
                onChange={(event) =>
                  setNewPassword(event.target.value)
                }
                minLength={8}
                required
              />
            </div>

            <div className="form-group">
              <label>Confirm New Password</label>

              <input
                type="password"
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(event.target.value)
                }
                minLength={8}
                required
              />
            </div>

            {passwordError && (
              <div className="dashboard-error">
                {passwordError}
              </div>
            )}

            {passwordMessage && (
              <div className="dashboard-success">
                {passwordMessage}
              </div>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={changingPassword}
            >
              {changingPassword
                ? "Changing..."
                : "Change Password"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default Settings;