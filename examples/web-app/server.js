import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 4000);

const sessions = new Set();

async function serve(res, file, status = 200) {
  const body = await readFile(path.join(here, "public", file));
  res.writeHead(status, { "content-type": file.endsWith(".html") ? "text/html; charset=utf-8" : "text/plain" });
  res.end(body);
}

function json(res, status, body, extraHeaders = {}) {
  res.writeHead(status, { "content-type": "application/json", ...extraHeaders });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    let buf = "";
    req.on("data", (c) => (buf += c));
    req.on("end", () => resolve(buf));
    req.on("error", reject);
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const cookie = (req.headers.cookie ?? "").split(";").map((s) => s.trim());
  const session = cookie.find((c) => c.startsWith("session="))?.slice("session=".length);
  const authed = session && sessions.has(session);

  if (url.pathname === "/health") return json(res, 200, { status: "ok" });
  if (url.pathname === "/" || url.pathname === "/login") return serve(res, "login.html");

  if (url.pathname === "/auth" && req.method === "POST") {
    const bodyRaw = await readBody(req);
    const body = new URLSearchParams(bodyRaw);
    if (body.get("email") === "test@example.com" && body.get("password") === "test-password") {
      const sid = "s_" + Math.random().toString(36).slice(2);
      sessions.add(sid);
      res.writeHead(303, {
        "set-cookie": `session=${sid}; HttpOnly; Path=/; SameSite=Lax`,
        location: "/dashboard",
      });
      return res.end();
    }
    return serve(res, "login-error.html", 401);
  }

  if (url.pathname === "/dashboard") {
    if (!authed) {
      res.writeHead(302, { location: "/login" });
      return res.end();
    }
    return serve(res, "dashboard.html");
  }

  json(res, 404, { error: "not_found" });
});

server.listen(PORT, () => console.log(`[web-app] listening on ${PORT}`));
