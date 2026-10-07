import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

function ClientProposals() {
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadProposals = async () => {
      try {
        const response = await api.get("proposals/client/");
        setProposals(response.data);
      } catch (err) {
        console.error("Client proposals error:", err);
        setError(
          err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to load proposals."
        );
      } finally {
        setLoading(false);
      }
    };

    loadProposals();
  }, []);

  if (loading) {
    return <div style={{ padding: "24px" }}>Loading proposals...</div>;
  }

  if (error) {
    return (
      <div style={{ padding: "24px", color: "crimson" }}>
        {error}
      </div>
    );
  }

  return (
    <div style={{ padding: "24px" }}>
      <h1>My Proposals</h1>

      {proposals.length === 0 ? (
        <p style={{ marginTop: "20px" }}>
          No proposals available.
        </p>
      ) : (
        <div style={{ marginTop: "20px" }}>
          {proposals.map((proposal) => (
            <div
              key={proposal.id}
              style={{
                padding: "20px",
                marginBottom: "15px",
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
                  <h3>{proposal.proposal_number}</h3>

                  {proposal.project_name && (
                    <p>Project: {proposal.project_name}</p>
                  )}

                  {proposal.estimate_number && (
                    <p>Estimate: {proposal.estimate_number}</p>
                  )}

                  <p>Status: {proposal.status}</p>

                  <p>
                    Issue Date: {proposal.issue_date}
                  </p>

                  {proposal.expiry_date && (
                    <p>
                      Expiry Date: {proposal.expiry_date}
                    </p>
                  )}
                </div>

                <div style={{ textAlign: "right" }}>
                  <p>Total</p>
                  <h2>₹{proposal.total}</h2>

                  <Link to={`/client-proposals/${proposal.id}`}>
                    View Proposal
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ClientProposals;