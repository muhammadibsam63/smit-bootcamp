import mongoose from "mongoose";
import { describe, expect, it } from "vitest";

// Importing the database entry point must register every model, so a
// cold-started route that populates a ref never hits MissingSchemaError
// (the production /api/public/projects failure: Project.studentId -> "User").
import "@/lib/db";

describe("model registry", () => {
  it("registers the populate ref targets used across API routes", () => {
    for (const name of ["User", "Batch", "Bootcamp", "Campus", "Project", "Certificate"]) {
      expect(mongoose.models[name], `${name} model should be registered`).toBeDefined();
      expect(() => mongoose.model(name)).not.toThrow();
    }
  });
});
