import { io } from "socket.io-client";

let socket;

export function connectSocket(accessToken) {
  if (!accessToken) {
    throw new Error("An access token is required to connect to multiplayer.");
  }

  if (!socket) {
    socket = io(import.meta.env.VITE_SOCKET_URL || "http://localhost:5000", {
      autoConnect: false,
      auth: { token: accessToken },
      withCredentials: true,
    });
  } else {
    socket.auth = { token: accessToken };
  }

  if (!socket.connected) {
    socket.connect();
  }

  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
}
