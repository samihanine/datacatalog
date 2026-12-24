import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), mode === "html" && viteSingleFile()],
  resolve: { alias: { "@": resolve("src"), "@shared": resolve("shared") } },
  server: {
    proxy: { "/api": "http://127.0.0.1:4180", "/images": "http://127.0.0.1:4180" },
    // The server writes there: its files are not the app's.
    watch: { ignored: ["**/.local/**"] },
  },
  build: { outDir: mode === "html" ? "dist-html" : "dist" },
}));
