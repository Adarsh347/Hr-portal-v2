import { createContext, useContext, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

function getTokenClaims(token) {
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch {
    return {};
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("user");
    if (!savedUser) return null;

    const parsedUser = JSON.parse(savedUser);
    const accessToken = localStorage.getItem("access_token");
    const tokenClaims = accessToken ? getTokenClaims(accessToken) : {};

    return {
      ...parsedUser,
      auth_user_id: parsedUser.auth_user_id ?? tokenClaims.user_id,
    };
  });

  const login = async (username, password) => {
    const response = await api.post("auth/token/", {
      username,
      password,
    });

    const accessToken = response.data.access;

    localStorage.setItem("access_token", accessToken);
    localStorage.setItem("refresh_token", response.data.refresh);

    const tokenClaims = getTokenClaims(accessToken);
    const role = tokenClaims.role;

    let userData;

    if (role === "CLIENT") {
      const dashboardResponse = await api.get("dashboard/client/");
      userData = {
        ...dashboardResponse.data.client,
        role: "CLIENT",
        auth_user_id: tokenClaims.user_id,
      };
    } else {
      const dashboardResponse = await api.get("dashboard/my/");
      userData = {
        ...dashboardResponse.data.employee,
        role,
        auth_user_id: tokenClaims.user_id,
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
