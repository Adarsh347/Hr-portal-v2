import { useEffect, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

function Leave() {
  const { user } = useAuth();

  const isHR =
    user?.role === "HR_ADMIN" ||
    user?.role === "SUPER_ADMIN";

  const [leaveTypes, setLeaveTypes] = useState([]);
  const [balances, setBalances] = useState([]);
  const [requests, setRequests] = useState([]);

  const [leaveType, setLeaveType] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadLeaveData = async () => {
    try {
      setLoading(true);
      setError("");

      const [
        typesResponse,
        balancesResponse,
        requestsResponse,
      ] = await Promise.all([
        api.get("leave/types/"),
        api.get("leave/balances/"),
        api.get("leave/requests/"),
      ]);

      setLeaveTypes(typesResponse.data);
      setBalances(balancesResponse.data);
      setRequests(requestsResponse.data);
    } catch (err) {
      console.error("Leave error:", err);

      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to load leave information."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaveData();
  }, []);

  const calculateDays = () => {
    if (!startDate || !endDate) {
      return 0;
    }

    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T00:00:00`);

    if (end < start) {
      return 0;
    }

    const difference =
      end.getTime() - start.getTime();

    return (
      Math.floor(
        difference / (1000 * 60 * 60 * 24)
      ) + 1
    );
  };

  const requestedDays = calculateDays();

  const handleStartDateChange = (event) => {
    const value = event.target.value;

    setStartDate(value);

    if (endDate && value > endDate) {
      setEndDate("");
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setSubmitting(true);
    setMessage("");
    setError("");

    if (!leaveType) {
      setError("Please select a leave type.");
      setSubmitting(false);
      return;
    }

    if (!startDate || !endDate) {
      setError(
        "Please select both start and end dates."
      );
      setSubmitting(false);
      return;
    }

    if (endDate < startDate) {
      setError(
        "End date cannot be before start date."
      );
      setSubmitting(false);
      return;
    }

    if (requestedDays <= 0) {
      setError(
        "Please select valid leave dates."
      );
      setSubmitting(false);
      return;
    }

    try {
      await api.post("leave/requests/", {
        leave_type: Number(leaveType),
        start_date: startDate,
        end_date: endDate,
        reason,
      });

      setMessage(
        "Leave request submitted successfully."
      );

      setLeaveType("");
      setStartDate("");
      setEndDate("");
      setReason("");

      await loadLeaveData();
    } catch (err) {
      console.error(
        "Leave request error:",
        err
      );

      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to submit leave request."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case "APPROVED":
        return "leave-status approved";

      case "REJECTED":
        return "leave-status rejected";

      case "CANCELLED":
        return "leave-status cancelled";

      default:
        return "leave-status pending";
    }
  };

  const handleApprove = async (requestId) => {
    try {
      setError("");
      setMessage("");

      await api.post(
        `leave/requests/${requestId}/approve/`
      );

      setMessage(
        "Leave request approved successfully."
      );

      await loadLeaveData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to approve leave request."
      );
    }
  };

  const handleReject = async (requestId) => {
    const rejectionReason = window.prompt(
      "Enter the rejection reason:"
    );

    if (!rejectionReason) {
      return;
    }

    try {
      setError("");
      setMessage("");

      await api.post(
        `leave/requests/${requestId}/reject/`,
        {
          rejection_reason: rejectionReason,
        }
      );

      setMessage(
        "Leave request rejected successfully."
      );

      await loadLeaveData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to reject leave request."
      );
    }
  };

  const handleCancel = async (requestId) => {
    if (
      !window.confirm(
        "Cancel this leave request?"
      )
    ) {
      return;
    }

    try {
      setError("");
      setMessage("");

      await api.post(
        `leave/requests/${requestId}/cancel/`
      );

      setMessage(
        "Leave request cancelled successfully."
      );

      await loadLeaveData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to cancel leave request."
      );
    }
  };

  if (loading) {
    return (
      <p>Loading leave information...</p>
    );
  }

  return (
    <div>
      {/* Page Header */}
      <div className="dashboard-header">
        <div>
          <h2>Leave Management</h2>
          <p>
            View your leave balance and manage
            leave requests.
          </p>
        </div>
      </div>

      {/* Success Message */}
      {message && (
        <div className="success-message">
          {message}
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="dashboard-error">
          {error}
        </div>
      )}

      {/* Leave Balances */}
      <div className="leave-balance-grid">
        {balances.length === 0 ? (
          <div className="dashboard-card">
            <p>
              No leave balances available.
            </p>
          </div>
        ) : (
          balances.map((balance) => (
            <div
              className="leave-balance-card"
              key={balance.id}
            >
              <span>
                {balance.leave_type_name}
              </span>

              <strong>
                {balance.remaining_days}
              </strong>

              <small>
                {balance.used_days} used /{" "}
                {balance.allocated_days} allocated
              </small>
            </div>
          ))
        )}
      </div>

      {/* Request Leave */}
      <div className="dashboard-card leave-form-card">
        <div className="card-header">
          <h3>Request Leave</h3>
        </div>

        <form
          onSubmit={handleSubmit}
          className="leave-form"
        >
          <div className="form-row">
            {/* Leave Type */}
            <div className="form-group">
              <label>Leave Type</label>

              <select
                value={leaveType}
                onChange={(event) =>
                  setLeaveType(
                    event.target.value
                  )
                }
                required
              >
                <option value="">
                  Select leave type
                </option>

                {leaveTypes.map((type) => (
                  <option
                    key={type.id}
                    value={type.id}
                  >
                    {type.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Start Date */}
            <div className="form-group">
              <label>Start Date</label>

              <input
                type="date"
                value={startDate}
                onChange={
                  handleStartDateChange
                }
                required
              />
            </div>

            {/* End Date */}
            <div className="form-group">
              <label>End Date</label>

              <input
                type="date"
                value={endDate}
                min={
                  startDate || undefined
                }
                onChange={(event) =>
                  setEndDate(
                    event.target.value
                  )
                }
                required
              />
            </div>
          </div>

          {/* Requested Days */}
          {requestedDays > 0 && (
            <div className="leave-days-preview">
              Requested Leave Days:{" "}
              <strong>
                {requestedDays}
              </strong>
            </div>
          )}

          {/* Reason */}
          <div className="form-group">
            <label>Reason</label>

            <textarea
              value={reason}
              onChange={(event) =>
                setReason(event.target.value)
              }
              placeholder="Enter the reason for your leave"
              rows="4"
              required
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            className="submit-button"
            disabled={submitting}
          >
            {submitting
              ? "Submitting..."
              : "Submit Leave Request"}
          </button>
        </form>
      </div>

      {/* Leave History */}
      <div className="dashboard-card">
        <div className="card-header">
          <h3>Leave History</h3>
        </div>

        {requests.length === 0 ? (
          <p>No leave requests found.</p>
        ) : (
          <div className="table-wrapper">
            <table className="attendance-table leave-history-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Days</th>
                  <th>Status</th>
                  <th>Reason</th>
                  <th>Review</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {requests.map((request) => (
                  <tr key={request.id}>
                    {/* Type */}
                    <td>
                      {request.leave_type_name}
                    </td>

                    {/* Start */}
                    <td>
                      {request.start_date}
                    </td>

                    {/* End */}
                    <td>
                      {request.end_date}
                    </td>

                    {/* Days */}
                    <td>
                      {request.days}
                    </td>

                    {/* Status */}
                    <td>
                      <span
                        className={getStatusClass(
                          request.status
                        )}
                      >
                        {request.status}
                      </span>
                    </td>

                    {/* Reason */}
                    <td>
                      {request.reason}
                    </td>

                    {/* Review */}
                    <td>
                      {request.status ===
                        "REJECTED" &&
                      request.rejection_reason ? (
                        <span className="leave-rejection-reason">
                          {
                            request.rejection_reason
                          }
                        </span>
                      ) : request.status ===
                        "APPROVED" ? (
                        <span className="leave-approved-text">
                          Approved
                        </span>
                      ) : request.status ===
                        "PENDING" ? (
                        <span className="leave-pending-text">
                          Awaiting review
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>

                    {/* Actions */}
                    <td>
                      {request.status ===
                      "PENDING" ? (
                        isHR ? (
                          <>
                            <button
                              type="button"
                              className="leave-approve-btn"
                              onClick={() =>
                                handleApprove(
                                  request.id
                                )
                              }
                            >
                              Approve
                            </button>

                            <button
                              type="button"
                              className="leave-reject-btn"
                              onClick={() =>
                                handleReject(
                                  request.id
                                )
                              }
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="leave-cancel-btn"
                            onClick={() =>
                              handleCancel(
                                request.id
                              )
                            }
                          >
                            Cancel
                          </button>
                        )
                      ) : (
                        "No action"
                      )}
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

export default Leave;