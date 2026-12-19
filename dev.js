// Local preview: serves index.html and the /api functions on http://127.0.0.1:3000
import http from "node:http";
import { readFile } from "node:fs/promises";

const PORT = Number(process.env.PORT || 3000);
http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  try {
    if (pathname.startsWith("/api/")) {
      const name = pathname.slice(5).replace(/[^a-z-]/g, "");
      const mod = await import(`./api/${name}.js`);
      return await mod.default(req, res);
    }
    if (pathname === "/" || pathname === "/index.html") {
      res.setHeader("content-type", "text/html; charset=utf-8");
      return res.end(await readFile("index.html"));
    }
    res.statusCode = 404;
    res.end("Not found");
  } catch (e) {
    console.error(e);
    res.statusCode = 500;
    res.end("Server error");
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Cross Threads on http://127.0.0.1:${PORT}`));
