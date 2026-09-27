import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.PORT ?? 3000);
const orders = new Map();

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    let buf = "";
    req.on("data", (c) => (buf += c));
    req.on("end", () => {
      if (!buf) return resolve({});
      try {
        resolve(JSON.parse(buf));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

const server = createServer(async (req, res) => {
  // Access log carries the caller's request id so failures can be traced to log lines.
  const rid = req.headers["x-request-id"] ?? "-";
  res.on("finish", () => {
    const line = `[node-service] request_id=${rid} ${req.method} ${req.url} -> ${res.statusCode}`;
    if (res.statusCode >= 400) console.error(line);
    else console.log(line);
  });
  if (req.url === "/health" && req.method === "GET") {
    return json(res, 200, { status: "ok" });
  }
  if (req.url === "/orders" && req.method === "POST") {
    let body;
    try {
      body = await readBody(req);
    } catch {
      return json(res, 400, { error: "invalid_json" });
    }
    const { product_id, amount } = body;
    if (!product_id || typeof product_id !== "string") return json(res, 400, { error: "product_id_required" });
    if (typeof amount !== "number" || amount <= 0) return json(res, 400, { error: "amount_must_be_positive" });
    const id = randomUUID();
    const order = { id, product_id, amount, status: "created", createdAt: new Date().toISOString() };
    orders.set(id, order);
    return json(res, 201, { status: "created", order });
  }
  if (req.url?.startsWith("/orders/") && req.method === "GET") {
    const id = req.url.slice("/orders/".length);
    const o = orders.get(id);
    if (!o) return json(res, 404, { error: "not_found" });
    return json(res, 200, { order: o });
  }
  json(res, 404, { error: "not_found" });
});

server.listen(PORT, () => {
  console.log(`[node-service] listening on ${PORT}`);
});
