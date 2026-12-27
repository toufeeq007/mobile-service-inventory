import { createContext, useContext, useState, useEffect } from "react";
import client from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("sb_token");
    const storedUser = localStorage.getItem("sb_user");
    if (!token || !storedUser) {
      setLoading(false);
      return;
    }

    // Validate the stored token with the server so revoked or expired
    // sessions (for example after a password reset) are cleared immediately.
    let cancelled = false;
    client
      .get("/auth/me")
      .then((response) => {
        if (cancelled) return;
        const userData = {
          username: response.data.username,
          role: response.data.role,
        };
        localStorage.setItem("sb_user", JSON.stringify(userData));
        setUser(userData);
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem("sb_token");
        localStorage.removeItem("sb_user");
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (username, password) => {
    const response = await client.post("/auth/login", {
      username,
      password,
    });
    const { access_token, role } = response.data;
    const userData = { username, role };
    localStorage.setItem("sb_token", access_token);
    localStorage.setItem("sb_user", JSON.stringify(userData));
    setUser(userData);
    return userData;
  };

  const logout = () => {
    localStorage.removeItem("sb_token");
    localStorage.removeItem("sb_user");
    setUser(null);
    window.location.href = "/login";
  };

  const value = {
    user,
    loading,
    login,
    logout,
    isAuthenticated: !!user,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
