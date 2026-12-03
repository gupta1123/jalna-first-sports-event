"use client";

import axios from "axios";
import Cookies from "js-cookie";
type User = { id?: string; _id?: string; email?: string; role?: string };

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://jalnafirst-d1c348495722.herokuapp.com";

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Enable cookies for secure auth
});

// Add request interceptor for Bearer token (fallback for current implementation)
api.interceptors.request.use((config) => {
  const token = Cookies.get("ss_token");
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Add response interceptor for centralized error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthLogin = error?.config?.url?.includes("/api/auth/login");
    if (!isAuthLogin && error?.response?.status === 401 && typeof window !== "undefined") {
      // Clear any existing token
      try {
        Cookies.remove("ss_token");
      } catch {}

      // Redirect to login with current path as next parameter
      const next = window.location.pathname || "/";
      window.location.href = `/login?next=${encodeURIComponent(next)}`;
    }
    return Promise.reject(error);
  }
);

export function setAuthToken(token: string | null) {
  if (token) Cookies.set("ss_token", token, { sameSite: "lax" });
  else Cookies.remove("ss_token");
}

export function clearAuthToken() {
  Cookies.remove("ss_token");
}

export type LoginPayload = { email: string; password: string };
export async function login(payload: LoginPayload): Promise<{ message: string; token: string; user: User }>{
  const res = await api.post("/api/auth/login", payload);
  return res.data as { message: string; token: string; user: User };
}
