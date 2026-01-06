import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  root: path.resolve(__dirname, "renderer"),
  base: "./",
  build: {
    outDir: path.resolve(__dirname, "dist/renderer"),
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      "vexa-ide": path.resolve(__dirname, "../vexa-ide"),
      "vexa-core-host": path.resolve(__dirname, "../vexa-core-host/src/index.ts"),
    },
  },
});
