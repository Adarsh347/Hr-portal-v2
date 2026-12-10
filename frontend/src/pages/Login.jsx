
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const DEMO_USERNAME = "demo_employee_01";
const DEMO_PASSWORD = "SET_YOUR_UNIQUE_DEMO_PASSWORD";

function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const fillDemoCredentials = () => {
    setUsername(DEMO_USERNAME);
    setPassword(DEMO_PASSWORD);
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      localStorage.removeItem("user");

      const userData = await login(username, password);

      if (userData.role === "CLIENT") {
        navigate("/client-dashboard");
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      console.error("LOGIN ERROR:", err);
      console.error("RESPONSE:", err.response);
      console.error("REQUEST:", err.request);

      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          err.message ||
          "Login failed."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <h1>HR Portal</h1>
          <p>Sign in to your account</p>
        </div>

        <form onSubmit={handleSubmit}>
          <label>Username</label>
          <input
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter your username"
            required
          />

          <label>Password</label>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
          />

          {error && <div className="login-error">{error}</div>}

          <button type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        
{/* Public Demo Access */}
<div
  style={{
    marginTop: "24px",
    padding: "18px",
    border: "1px solid #d1d5db",
    borderRadius: "12px",
  }}
>
  <h3 style={{ textAlign: "center", marginBottom: "8px" }}>
    Explore HR Portal
  </h3>

  <p style={{ textAlign: "center", fontSize: "14px" }}>
    Choose a demo role to explore the application.
  </p>

  {[
    {
      role: "Employee",
      username: "demo_employee_01",
      password: "Admin@123",
      description: "Explore employee features, attendance, leave and tasks.",
    },
    {
      role: "Client",
      username: "karan_client",
      password: "Admin@123",
      description: "Explore client projects, invoices and communication.",
    },
    {
      role: "HR Admin",
      username: "Adarsh",
      password: "Admin@123",
      description: "Explore HR administration and management features.",
    },
  ].map((account) => (
    <div
      key={account.role}
      style={{
        marginTop: "14px",
        padding: "14px",
        border: "1px solid #d1d5db",
        borderRadius: "10px",
      }}
    >
      <h4>{account.role}</h4>

      <p style={{ fontSize: "13px" }}>
        {account.description}
      </p>

      <p style={{ fontSize: "13px" }}>
        <strong>Username:</strong> {account.username}
      </p>

      <p style={{ fontSize: "13px" }}>
        <strong>Password:</strong> {account.password}
      </p>

      <button
        type="button"
        onClick={() => {
          setUsername(account.username);
          setPassword(account.password);
          setError("");
        }}
        style={{
          width: "100%",
          padding: "10px",
          marginTop: "8px",
          borderRadius: "8px",
          cursor: "pointer",
        }}
      >
        Use {account.role} Account
      </button>
    </div>
  ))}
</div>

      </div>
    </div>
  );
}

export default Login;
