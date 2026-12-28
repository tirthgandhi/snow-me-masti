import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const backendTarget = process.env.SNOW_BACKEND_URL || "http://127.0.0.1:5000";

export default defineConfig({
  plugins: [react()],
  // Default to a same-origin socket so the Vite proxy handles sockets for
  // localhost, LAN and tunneled dev sessions alike. Set VITE_SOCKET_URL only
  // when the client talks to a backend on a different origin.
  define: {
    __SOCKET_SERVER_URL__: JSON.stringify(process.env.VITE_SOCKET_URL || ""),
  },
  optimizeDeps: {
    include: ["socket.io-client", "framer-motion", "lucide-react"],
  },
  server: {
    port: 5173,
    allowedHosts: [".trycloudflare.com"],
    proxy: {
      "/socket.io": {
        target: backendTarget,
        ws: true,
      },
      "/api": {
        target: backendTarget,
      },
    },
  },
  test: {
    include: ["src/**/*.test.{js,jsx}"],
  },
});
