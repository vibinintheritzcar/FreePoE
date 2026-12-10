import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  base: process.env.FREEPOE_BASE || "/",
  build: {
    format: "directory",
  },
});
