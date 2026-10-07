import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";

function ClientProposalDetails() {
  const { id } = useParams();

  const [proposal, setProposal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    const loadProposal = async () => {
      try {
        const response = await api.get(
          `proposals/client/${id}/`
        );

        setProposal(response.data);
      } catch (err) {
        console.error("Client proposal detail error:", err);
        setError(
          err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to load proposal."
        );
      } finally {
        setLoading(false);
      }
    };

    loadProposal();
  }, [id]);

  const handleAction = async (action) => {
    setActionLoading(true);
    setError("");

    try {
      const response = await api.post(
        `proposals/client/${id}/action/`,
        { action }
      );

      setProposal(response.data);
    } catch (err) {
      console.error("Proposal action error:", err);
      setError(
        err.response?.data?.detail ||
        err.response?.data?.message ||
        "Unable to update proposal."
      );
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: "24px" }}>
        Loading proposal...
      </div>
    );
  }

  if (error && !proposal) {
    return (
      <div style={{ padding: "24px", color: "crimson" }}>
        {error}
      </div>
    );
  }

  if (!proposal) {
    return (
      <div style={{ padding: "24px" }}>
        Proposal not found.
      </div>
    );
  }

  const canRespond = proposal.status === "SENT";

  return (
    <div style={{ padding: "24px" }}>
      <div style={{ marginBottom: "20px" }}>
        <Link to="/client-proposals">
          ← Back to Proposals
        </Link>
      </div>

      {error && (
        <div style={{ color: "crimson", marginBottom: "15px" }}>
          {error}
        </div>
      )}

      <div
        style={{
          padding: "24px",
          border: "1px solid #ddd",
          borderRadius: "10px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "20px",
          }}
        >
          <div>
            <h1>{proposal.proposal_number}</h1>

            <p>
              <strong>Status:</strong> {proposal.status}
            </p>

            {proposal.project_name && (
              <p>
                <strong>Project:</strong>{" "}
                {proposal.project_name}
              </p>
            )}

            {proposal.estimate_number && (
              <p>
                <strong>Estimate:</strong>{" "}
                {proposal.estimate_number}
              </p>
            )}
          </div>

          <div style={{ textAlign: "right" }}>
            <p>Issue Date: {proposal.issue_date}</p>

            {proposal.expiry_date && (
              <p>
                Expiry Date: {proposal.expiry_date}
              </p>
            )}
          </div>
        </div>

        <hr style={{ margin: "24px 0" }} />

        <h2>Proposal Items</h2>

        {proposal.items?.map((item) => (
          <div
            key={item.id}
            style={{
              display: "grid",
              gridTemplateColumns:
                "1fr 100px 150px 150px",
              gap: "15px",
              padding: "12px 0",
              borderBottom: "1px solid #eee",
            }}
          >
            <strong>{item.description}</strong>

            <div>Qty: {item.quantity}</div>

            <div>Unit: ₹{item.unit_price}</div>

            <div>Amount: ₹{item.amount}</div>
          </div>
        ))}

        <div
          style={{
            marginTop: "30px",
            marginLeft: "auto",
            maxWidth: "350px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 0",
            }}
          >
            <span>Subtotal</span>
            <strong>₹{proposal.subtotal}</strong>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 0",
            }}
          >
            <span>Discount</span>
            <strong>₹{proposal.discount}</strong>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 0",
            }}
          >
            <span>Tax</span>
            <strong>₹{proposal.tax}</strong>
          </div>

          <hr />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "10px 0",
              fontSize: "20px",
            }}
          >
            <strong>Total</strong>
            <strong>₹{proposal.total}</strong>
          </div>
        </div>

        {proposal.notes && (
          <div style={{ marginTop: "30px" }}>
            <h2>Notes</h2>
            <p>{proposal.notes}</p>
          </div>
        )}

        {proposal.terms && (
          <div style={{ marginTop: "20px" }}>
            <h2>Terms & Conditions</h2>
            <p>{proposal.terms}</p>
          </div>
        )}

        {canRespond && (
          <div
            style={{
              marginTop: "30px",
              display: "flex",
              gap: "12px",
            }}
          >
            <button
              onClick={() => handleAction("ACCEPT")}
              disabled={actionLoading}
            >
              {actionLoading ? "Updating..." : "Accept Proposal"}
            </button>

            <button
              onClick={() => handleAction("DECLINE")}
              disabled={actionLoading}
            >
              Decline Proposal
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default ClientProposalDetails;