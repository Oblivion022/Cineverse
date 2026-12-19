const express = require("express");

const router = express.Router();

// Mirrors worker/index.js allowlist so the TMDB credential never reaches the browser.
const ALLOWED_PATHS = [
  /^trending\/movie\/week$/,
  /^movie\/popular$/,
  /^movie\/top_rated$/,
  /^movie\/upcoming$/,
  /^search\/movie$/,
  /^discover\/movie$/,
  /^genre\/movie\/list$/,
  /^movie\/\d+$/,
  /^movie\/\d+\/watch\/providers$/,
  /^person\/\d+$/,
  /^person\/\d+\/movie_credits$/
];

function isAllowedPath(path) {
  return ALLOWED_PATHS.some((pattern) => pattern.test(path));
}

router.use(async (req, res) => {
  if (req.method !== "GET") {
    res.set("Allow", "GET");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const readToken = (process.env.TMDB_READ_TOKEN || "").trim();
  const apiKey = (process.env.TMDB_API_KEY || "").trim();

  if (!readToken && !apiKey) {
    return res.status(500).json({ error: "Movie service is not configured." });
  }

  const tmdbPath = req.path.replace(/^\/+|\/+$/g, "");
  if (!isAllowedPath(tmdbPath)) {
    return res.status(404).json({ error: "Endpoint not allowed." });
  }

  const tmdbUrl = new URL(`https://api.themoviedb.org/3/${tmdbPath}`);
  Object.keys(req.query || {}).forEach((key) => {
    if (key === "api_key") return;
    const val = req.query[key];
    if (Array.isArray(val)) {
      val.forEach((v) => tmdbUrl.searchParams.append(key, String(v)));
    } else if (val !== undefined && val !== null) {
      tmdbUrl.searchParams.append(key, String(val));
    }
  });

  const headers = { Accept: "application/json" };
  if (readToken) {
    headers.Authorization = `Bearer ${readToken}`;
  } else {
    tmdbUrl.searchParams.set("api_key", apiKey);
  }

  try {
    const response = await fetch(tmdbUrl, { headers });
    const body = await response.text();

    res.set("Content-Type", response.headers.get("content-type") || "application/json");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", response.ok ? "public, max-age=60" : "no-store");

    return res.status(response.status).send(body);
  } catch (err) {
    return res.status(502).json({ error: "Unable to reach the movie service." });
  }
});

module.exports = router;
