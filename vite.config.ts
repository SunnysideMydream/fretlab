import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  base: "/fretlab/",
  build: process.env.BENCH
    ? {
        outDir: "private/bench",
        rolldownOptions: { input: "tests/benchmark.html" },
      }
    : {},
  plugins: [react(), tailwindcss()],
  worker: { format: "es" },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
});
