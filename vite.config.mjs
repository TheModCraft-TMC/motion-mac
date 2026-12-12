import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: {
      input: ["index.html", "gpu.html"],
      onwarn(warning, warn) {
        // The demo is entirely client-side. The library build retains these directives.
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
      },
    },
  },
});
