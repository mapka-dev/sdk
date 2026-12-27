import react from "@chyzwar/oxlint-config/react";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [react],
  ignorePatterns: [".yarn/**"],
  overrides: [
    {
      // terra-draw's typings do not resolve under nodenext, so its mode classes have no type
      files: ["packages/maplibre-gl-sdk/src/controls/MapkaDrawControl.tsx"],
      rules: { "typescript/no-unsafe-call": "off" },
    },
    {
      // `expect(marker.addTo)` reads a mock's calls and never calls it
      files: ["**/*.test.ts"],
      rules: { "typescript/unbound-method": "off" },
    },
  ],
});
