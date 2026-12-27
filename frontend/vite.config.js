import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In production (npm run build), VITE_API_URL should be "" so the frontend
// uses relative /api URLs served by the same FastAPI process.
// In development (npm run dev), VITE_API_URL defaults to http://localhost:8000
// via the Vite proxy below.
const apiUrl = process.env.VITE_API_URL || "";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
  define: {
    // Expose VITE_API_URL to the frontend code
    "import.meta.env.VITE_API_URL": JSON.stringify(apiUrl),
  },
});
