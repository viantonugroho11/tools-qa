import { describe, it, expect } from "vitest";
import { redactSecrets } from "../../src/security/secret-redactor.js";

describe("secret redactor", () => {
  it("redacts an AWS access key", () => {
    const { output, hits } = redactSecrets("key=AKIAABCDEFGHIJKLMNOP done");
    expect(output).toContain("[REDACTED:aws_access_key]");
    expect(hits.aws_access_key).toBe(1);
  });
  it("redacts a GitHub PAT", () => {
    const { output } = redactSecrets("token: ghp_" + "a".repeat(40));
    expect(output).toContain("[REDACTED:github_pat]");
  });
  it("redacts a private key block", () => {
    const raw = "-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----";
    const { output, hits } = redactSecrets(raw);
    expect(output).toContain("[REDACTED:private_key_block]");
    expect(hits.private_key_block).toBe(1);
  });
  it("leaves harmless text alone", () => {
    const r = redactSecrets("hello world");
    expect(r.output).toBe("hello world");
    expect(Object.keys(r.hits)).toHaveLength(0);
  });
  it("redacts a bearer token", () => {
    const { output } = redactSecrets("Authorization: Bearer eyJraWQ.MTIzNDU2Nzg5MA");
    expect(output).toContain("[REDACTED:");
  });
});
