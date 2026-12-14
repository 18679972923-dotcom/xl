/** Block direct access to /assets/* if the host would otherwise serve the upload tree. */
export default function handler(req, res) {
  res.statusCode = 404;
  res.setHeader("cache-control", "no-store");
  res.setHeader("content-type", "text/plain; charset=utf-8");
  res.end("not found");
}
