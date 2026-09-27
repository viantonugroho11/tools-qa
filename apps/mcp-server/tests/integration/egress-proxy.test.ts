import { describe, it, expect, afterAll, beforeAll } from "vitest";
import http from "node:http";
import net from "node:net";
import type { AddressInfo } from "node:net";
import { startEgressProxy } from "../../src/security/egress-proxy.js";
import type { EgressProxyHandle } from "../../src/runtime/sandbox.js";

let proxy: EgressProxyHandle;
let upstream: http.Server;
let upstreamPort: number;
const decisions: Array<{ host: string; allowed: boolean }> = [];

beforeAll(async () => {
  upstream = http.createServer((req, res) => res.end(`upstream saw ${req.url}`));
  await new Promise<void>((r) => upstream.listen(0, "127.0.0.1", r));
  upstreamPort = (upstream.address() as AddressInfo).port;
  proxy = await startEgressProxy({
    policy: { mode: "restricted", allowHosts: [] },
    onDecision: (d) => decisions.push({ host: d.host, allowed: d.allowed }),
  });
});

afterAll(async () => {
  await proxy.close();
  upstream.close();
});

function viaProxy(target: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: proxy.port, method: "GET", path: target }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

function connect(authority: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const s = net.connect(proxy.port, "127.0.0.1", () =>
      s.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`),
    );
    s.once("data", (d) => {
      resolve(d.toString().split("\r\n")[0]!);
      s.destroy();
    });
    s.on("error", reject);
  });
}

describe("egress proxy", () => {
  it("forwards plain HTTP to allowed hosts", async () => {
    const r = await viaProxy(`http://127.0.0.1:${upstreamPort}/ping?x=1`);
    expect(r.status).toBe(200);
    expect(r.body).toBe("upstream saw /ping?x=1");
  });
  it("denies plain HTTP to hosts outside the allowlist without resolving them", async () => {
    const r = await viaProxy("http://random.example.com/");
    expect(r.status).toBe(403);
    expect(r.body).toContain("not in allowlist");
  });
  it("denies CONNECT tunnels to disallowed hosts and allows loopback", async () => {
    expect(await connect("random.example.com:443")).toBe("HTTP/1.1 403 Forbidden");
    expect(await connect(`127.0.0.1:${upstreamPort}`)).toBe("HTTP/1.1 200 Connection Established");
  });
  it("records denials", () => {
    expect(proxy.denials.map((d) => d.host)).toEqual(["random.example.com", "random.example.com"]);
    expect(decisions.filter((d) => !d.allowed)).toHaveLength(2);
  });
});
