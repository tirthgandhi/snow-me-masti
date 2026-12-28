import { getAuthToken } from "./auth-token.js";

const API_BASE = String(import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, code = "REQUEST_FAILED", status = 0) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

/**
 * Thin fetch wrapper around the Express API. The JWT is attached from the
 * persisted session; callers may override it with `token: null` for guest calls.
 */
export async function api(path, { method = "GET", body, token, signal } = {}) {
  const authToken = token === undefined ? getAuthToken() : token;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      signal,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(authToken ? { authorization: `Bearer ${authToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiError("Cannot reach the game server. Check your connection and try again.", "NETWORK", 0);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = data?.error?.message || `Request failed (${response.status}).`;
    throw new ApiError(message, data?.error?.code || "REQUEST_FAILED", response.status);
  }
  return data;
}

export const apiRoutes = {
  maps: () => api("/api/maps", { token: null }),
  health: () => api("/api/health", { token: null }),
  roomInfo: (code) => api(`/api/rooms/${encodeURIComponent(code)}`, { token: null }),
  register: (payload) => api("/api/auth/register", { method: "POST", body: payload, token: null }),
  login: (payload) => api("/api/auth/login", { method: "POST", body: payload, token: null }),
  me: (token) => api("/api/auth/me", { token }),
  updateProfile: (payload) => api("/api/profile", { method: "PATCH", body: payload }),
  shop: () => api("/api/shop"),
  buyItem: (itemId) => api("/api/shop/buy", { method: "POST", body: { itemId } }),
  equipItem: (itemId) => api("/api/shop/equip", { method: "POST", body: { itemId } }),
  friends: () => api("/api/friends"),
  addFriend: (username) => api("/api/friends", { method: "POST", body: { username } }),
  removeFriend: (friendId) => api(`/api/friends/${encodeURIComponent(friendId)}`, { method: "DELETE" }),
  leaderboard: ({ mapId, scope = "global", mode = "all" } = {}) => {
    const query = new URLSearchParams();
    if (mapId) query.set("mapId", mapId);
    query.set("scope", scope);
    query.set("mode", mode);
    return api(`/api/leaderboards?${query.toString()}`);
  },
};
