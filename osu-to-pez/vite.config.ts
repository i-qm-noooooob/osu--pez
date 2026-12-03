import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  // Repository slug is osu--pez, so this must match the actual Pages path.
  base: "/osu--pez/",
  plugins: [react()],
  worker: { format: "es" },
  build: { target: "es2022", sourcemap: true }
});