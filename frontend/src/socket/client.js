import { io } from "socket.io-client";

let socket = null;

export function getSocket() {
  if (!socket) {
    const directUrl = import.meta.env.VITE_SOCKET_URL || (typeof __SOCKET_SERVER_URL__ !== "undefined" ? __SOCKET_SERVER_URL__ : "");
    socket = io(directUrl || undefined, {
      autoConnect: false,
    });
  }
  return socket;
}

export function emitWithAck(event, payload, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const socket = getSocket();

    const send = () => {
      socket.timeout(timeoutMs).emit(event, payload, (err, response) => {
        if (err) {
          resolve({ ok: false, error: "Server took too long to respond. Please try again." });
          return;
        }
        resolve(response || { ok: false, error: "Unexpected server response." });
      });
    };

    if (socket.connected) {
      send();
      return;
    }

    const onConnect = () => {
      window.clearTimeout(waitTimer);
      socket.off("connect_error", onError);
      send();
    };
    const onError = () => {
      window.clearTimeout(waitTimer);
      socket.off("connect", onConnect);
      resolve({ ok: false, error: "Cannot reach the game server. Please check your connection." });
    };
    const waitTimer = window.setTimeout(() => {
      socket.off("connect", onConnect);
      socket.off("connect_error", onError);
      resolve({ ok: false, error: "Connecting to server… please try again in a moment." });
    }, 4000);

    socket.once("connect", onConnect);
    socket.once("connect_error", onError);
    socket.connect();
  });
}
