import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "path";

/** Points the test run at a separate database so real platform data is never touched. */
function testUri(uri: string) {
  if (!uri) return uri;
  const m = uri.match(/^(mongodb(?:\+srv)?:\/\/[^/?]+)(\/[^?]*)?(\?.*)?$/);
  if (!m) return uri;
  return `${m[1]}/smit_qa_test${m[3] || ""}`;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, path.resolve(__dirname), "");
  return {
    resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
    test: {
      environment: "node",
      include: ["src/**/*.itest.ts"],
      env: {
        MONGODB_URI: testUri(env.MONGODB_URI || ""),
        SESSION_SECRET: env.SESSION_SECRET || "qa-secret-qa-secret-qa-secret-qa-secret-32",
        NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      },
      testTimeout: 90000,
      hookTimeout: 90000,
      fileParallelism: false,
    },
  };
});
