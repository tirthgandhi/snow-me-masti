import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const backendTarget = process.env.SCATTER_BACKEND_URL || "http://127.0.0.1:5000";

export default defineConfig({
  plugins: [react()],
  define: {
    __SOCKET_SERVER_URL__: JSON.stringify(process.env.VITE_SOCKET_URL || backendTarget),
  },
  optimizeDeps: {
    include: ["socket.io-client", "framer-motion", "lucide-react"],
  },
  server: {
    port: 5173,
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
