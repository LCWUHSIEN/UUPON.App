import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/web",
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: { "/api/": `http://localhost:${process.env.API_PORT ?? 8787}` },
  },
  build: { outDir: "../../dist", emptyOutDir: true },
});
