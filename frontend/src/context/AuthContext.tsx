import React, { createContext, useContext, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { setLogoutCallback } from "../lib/apiClient";
import { shouldPersistAuthSession } from "../lib/appConfig";

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  territory?: string;
  team?: string;
  department?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check sessionStorage first, then fall back to localStorage for persistent mobile/PWA inspector sessions
    const storedToken = sessionStorage.getItem("nexus_token") || localStorage.getItem("nexus_token");
    const storedUser = sessionStorage.getItem("nexus_user") || localStorage.getItem("nexus_user");

    if (storedToken && storedUser) {
      try {
        // Decode JWT payload safely handling Base64URL formatting for Safari/WebKit
        const payloadBase64 = storedToken.split(".")[1];
        let base64 = payloadBase64.replace(/-/g, "+").replace(/_/g, "/");
        while (base64.length % 4 !== 0) {
          base64 += "=";
        }
        const payloadJson = decodeURIComponent(
          escape(atob(base64))
        );
        const payload = JSON.parse(payloadJson);
        
        if (payload.exp && Date.now() >= payload.exp * 1000) {
          console.warn("[AUTH] Stored token has expired. Clearing session.");
          sessionStorage.removeItem("nexus_token");
          sessionStorage.removeItem("nexus_user");
          localStorage.removeItem("nexus_token");
          localStorage.removeItem("nexus_user");
        } else {
          const parsedUser = JSON.parse(storedUser);
          setToken(storedToken);
          setUser(parsedUser);
          // Re-hydrate sessionStorage when restored from persistent mobile storage
          sessionStorage.setItem("nexus_token", storedToken);
          sessionStorage.setItem("nexus_user", storedUser);
        }
      } catch (e) {
        console.error("[AUTH] Error decoding stored token. Clearing session:", e);
        sessionStorage.removeItem("nexus_token");
        sessionStorage.removeItem("nexus_user");
        localStorage.removeItem("nexus_token");
        localStorage.removeItem("nexus_user");
      }
    }
    setIsLoading(false);
  }, []);

  const queryClient = useQueryClient();

  const login = (newToken: string, newUser: User) => {
    queryClient.clear();
    setToken(newToken);
    setUser(newUser);
    const serializedUser = JSON.stringify(newUser);
    sessionStorage.setItem("nexus_token", newToken);
    sessionStorage.setItem("nexus_user", serializedUser);
    if (shouldPersistAuthSession(newUser?.role)) {
      localStorage.setItem("nexus_token", newToken);
      localStorage.setItem("nexus_user", serializedUser);
    } else {
      localStorage.removeItem("nexus_token");
      localStorage.removeItem("nexus_user");
    }
  };

  const logout = () => {
    queryClient.clear();
    setToken(null);
    setUser(null);
    sessionStorage.removeItem("nexus_token");
    sessionStorage.removeItem("nexus_user");
    localStorage.removeItem("nexus_token");
    localStorage.removeItem("nexus_user");
  };

  // Session inactivity timeout timer (10 minutes on desktop web; disabled for mobile field inspectors/PWA)
  useEffect(() => {
    if (!token || shouldPersistAuthSession(user?.role)) return;

    const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
    let timer: ReturnType<typeof setTimeout>;

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        console.warn("[AUTH] Session timed out due to inactivity.");
        logout();
      }, INACTIVITY_TIMEOUT_MS);
    };

    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((event) => window.addEventListener(event, resetTimer));

    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, resetTimer));
    };
  }, [token]);

  // Register logout callback for the apiClient
  useEffect(() => {
    setLogoutCallback(logout);
  }, []);

  if (isLoading) {
    return null; // Or a loading spinner
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
