import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // netlify dev proxies to port 5173, so fail instead of moving to another port
  server: { strictPort: true },
});
