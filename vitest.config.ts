import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

// Lets tests inspect renderer sources that touch the DOM at import time (lcd.ts creates an Image).
export default defineConfig({
  define: {
    BONUS_SCENE_SOURCE: JSON.stringify(readFileSync(new URL("./src/render/bonusScene.ts", import.meta.url), "utf8")),
  },
});
