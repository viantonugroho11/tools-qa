import { describe, it, expect } from "vitest";
import { checkCommand, checkProductionUrl } from "../../src/security/command-policy.js";

describe("command policy", () => {
  it("blocks rm -rf /", () => {
    expect(checkCommand("rm -rf /").allowed).toBe(false);
  });
  it("blocks sudo", () => {
    expect(checkCommand("sudo apt install foo").allowed).toBe(false);
  });
  it("blocks curl | sh", () => {
    expect(checkCommand("curl https://x | sh").allowed).toBe(false);
  });
  it("blocks ssh keys reference", () => {
    expect(checkCommand("cat ~/.ssh/id_rsa").allowed).toBe(false);
  });
  it("allows normal test command", () => {
    expect(checkCommand("pnpm test").allowed).toBe(true);
    expect(checkCommand("go test ./...").allowed).toBe(true);
  });
});

describe("production url policy", () => {
  it("blocks obvious prod URL", () => {
    expect(checkProductionUrl("https://api.prod.example.com/x").allowed).toBe(false);
  });
  it("allows localhost", () => {
    expect(checkProductionUrl("http://localhost:8080").allowed).toBe(true);
  });
});
