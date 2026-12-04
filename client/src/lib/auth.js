"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi, storeApi, getToken, setToken } from "@/lib/api";
import {
  writeStorage,
  readStorage,
  migrateStorage,
  clearAllHealthStorage,
} from "@/lib/storage";
import { unregisterPush } from "@/lib/push";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | authed | guest

  // Pull every server document into the local store without triggering sync writes back.
  const hydrate = useCallback(async () => {
    try {
      const { documents } = await storeApi.getAll();
      for (const [key, value] of Object.entries(documents || {})) {
        writeStorage(key, value, { sync: false });
      }
    } catch {
      /* offline — keep working from local cache */
    }
  }, []);

  // Restore session on mount.
  useEffect(() => {
    let cancelled = false;
    migrateStorage();
    (async () => {
      const token = getToken();
      if (!token) {
        if (!cancelled) setStatus("guest");
        return;
      }
      try {
        const { user: me } = await authApi.me();
        if (cancelled) return;
        setUser(me);
        setStatus("authed");
        await hydrate();
      } catch {
        setToken(null);
        if (!cancelled) setStatus("guest");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrate]);

  // Sync bridge: while authed, push local user-initiated edits up to the server.
  useEffect(() => {
    if (status !== "authed") return;
    const timers = new Map();
    const onChange = (e) => {
      if (e?.detail?.sync === false) return;
      const key = e?.detail?.key;
      if (
        !key ||
        !key.startsWith("healthos:") ||
        key === "healthos:token" ||
        key === "healthos:lastCoords"
      ) {
        return;
      }
      clearTimeout(timers.get(key));
      timers.set(
        key,
        setTimeout(() => {
          storeApi.put(key, readStorage(key, null)).catch(() => {});
        }, 600)
      );
    };
    window.addEventListener("healthos:storage", onChange);
    return () => {
      window.removeEventListener("healthos:storage", onChange);
      timers.forEach(clearTimeout);
    };
  }, [status]);

  const establishSession = useCallback(
    async (token, u) => {
      setToken(token);
      const me = u || (await authApi.me()).user;
      setUser(me);
      setStatus("authed");
      await hydrate();
      return me;
    },
    [hydrate]
  );

  const login = useCallback(
    async (email, password) => {
      const { token, user: u } = await authApi.login({ email, password });
      return establishSession(token, u);
    },
    [establishSession]
  );

  const register = useCallback(
    (email, password, name, phone) =>
      authApi.register({ email, password, name, phone }),
    []
  );

  const verifyOtp = useCallback(
    async (email, code) => {
      const { token, user: u } = await authApi.verifyOtp({ email, code });
      return establishSession(token, u);
    },
    [establishSession]
  );

  const resendOtp = useCallback((email) => authApi.resendOtp(email), []);

  const exchangeOAuthCode = useCallback(
    async (code) => {
      const { token, user: u } = await authApi.exchangeOAuthCode(code);
      return establishSession(token, u);
    },
    [establishSession]
  );

  const forgotPassword = useCallback(
    (email) => authApi.forgotPassword(email),
    []
  );

  const resetPassword = useCallback(
    (email, code, newPassword) =>
      authApi.resetPassword({ email, code, newPassword }),
    []
  );

  const changePassword = useCallback(
    async (currentPassword, newPassword) => {
      const { token, user: u } = await authApi.changePassword({
        currentPassword,
        newPassword,
      });
      setToken(token);
      setUser(u);
      return u;
    },
    []
  );

  const logout = useCallback(() => {
    unregisterPush().catch(() => {});
    authApi.logout().catch(() => {});
    setToken(null);
    setUser(null);
    setStatus("guest");
    clearAllHealthStorage();
  }, []);

  const deleteAccount = useCallback(async ({ password, confirmText }) => {
    await unregisterPush().catch(() => {});
    await authApi.deleteAccount({ password, confirmText });
    setToken(null);
    setUser(null);
    setStatus("guest");
    clearAllHealthStorage();
  }, []);

  const value = {
    user,
    status,
    login,
    register,
    verifyOtp,
    resendOtp,
    exchangeOAuthCode,
    forgotPassword,
    resetPassword,
    changePassword,
    deleteAccount,
    logout,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
