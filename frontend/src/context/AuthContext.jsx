import { createContext, useContext, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

function getRoleFromToken(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.role;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("user");
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const login = async (username, password) => {
    const response = await api.post("auth/token/", {
      username,
      password,
    });

    const accessToken = response.data.access;

    localStorage.setItem("access_token", accessToken);
    localStorage.setItem("refresh_token", response.data.refresh);

    const role = getRoleFromToken(accessToken);

    let userData;

    if (role === "CLIENT") {
      const dashboardResponse = await api.get("dashboard/client/");
      userData = {
        ...dashboardResponse.data.client,
        role: "CLIENT",
      };
    } else {
      const dashboardResponse = await api.get("dashboard/my/");
      userData = {
        ...dashboardResponse.data.employee,
        role,
      };
    }

    localStorage.setItem("user", JSON.stringify(userData));
    setUser(userData);

    return userData;
  };

  const logout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
