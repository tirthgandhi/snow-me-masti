import { io } from "socket.io-client";
import { getAuthToken } from "../lib/auth-token.js";

let socket = null;

export function getSocket() {
  if (!socket) {
    const directUrl = import.meta.env.VITE_SOCKET_URL || (typeof __SOCKET_SERVER_URL__ !== "undefined" ? __SOCKET_SERVER_URL__ : "");
    socket = io(directUrl || undefined, {
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
      // Re-read the JWT on every (re)connect so sign-in / sign-out applies instantly.
      auth: (callback) => {
        const token = getAuthToken();
        callback(token ? { token } : {});
      },
    });
  }
  return socket;
}

/**
 * Applies a changed JWT to the live socket. Socket.IO only reads `auth` during
 * the handshake, so an already-connected socket is reconnected. The room
 * provider rejoins the stored seat on the next `connect` event.
 */
export function syncSocketAuth() {
  if (!socket) return;
  if (socket.connected) {
    socket.disconnect();
    socket.connect();
  }
}

export function emitWithAck(event, payload, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const activeSocket = getSocket();

    const send = () => {
      activeSocket.timeout(timeoutMs).emit(event, payload, (err, response) => {
        if (err) {
          resolve({ ok: false, error: "Server took too long to respond. Please try again.", code: "TIMEOUT" });
          return;
        }
        resolve(response || { ok: false, error: "Unexpected server response.", code: "EMPTY_RESPONSE" });
      });
    };

    if (activeSocket.connected) {
      send();
      return;
    }

    const onConnect = () => {
      window.clearTimeout(waitTimer);
      activeSocket.off("connect_error", onError);
      send();
    };
    const onError = () => {
      window.clearTimeout(waitTimer);
      activeSocket.off("connect", onConnect);
      resolve({ ok: false, error: "Cannot reach the game server. Please check your connection.", code: "NETWORK" });
    };
    const waitTimer = window.setTimeout(() => {
      activeSocket.off("connect", onConnect);
      activeSocket.off("connect_error", onError);
      resolve({ ok: false, error: "Connecting to the game server… please try again in a moment.", code: "TIMEOUT" });
    }, 5000);

    activeSocket.once("connect", onConnect);
    activeSocket.once("connect_error", onError);
    activeSocket.connect();
  });
}
