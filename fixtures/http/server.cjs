const http = require("node:http");
const server = http.createServer((req, res) => {
  res.writeHead(req.url === "/readyz" ? 200 : 404);
  res.end("Vivativo fixture");
});
server.listen(18765, "127.0.0.1");
process.on("SIGTERM", () => server.close(() => process.exit(0)));
