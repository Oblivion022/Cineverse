const express = require("express");

const router = express.Router();

const cache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

function getCached(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function setCached(key, value) {
  cache.set(key, { at: Date.now(), value });
}

// GET /api/omdb?i=tt3896198  OR  GET /api/omdb?t=Inception&y=2010
router.get("/", async (req, res) => {
  const apiKey = (process.env.OMDB_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(503).json({ error: "OMDb service is not configured." });
  }

  const imdbId = String(req.query.i || "").trim();
  const title = String(req.query.t || "").trim();
  const year = String(req.query.y || "").trim();

  if (!imdbId && !title) {
    return res.status(400).json({ error: "Provide an IMDb ID (?i=) or title (?t=)." });
  }

  if (imdbId && !/^tt\d{5,12}$/i.test(imdbId)) {
    return res.status(400).json({ error: "Invalid IMDb ID." });
  }

  const cacheKey = imdbId ? `i:${imdbId.toLowerCase()}` : `t:${title.toLowerCase()}|y:${year}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return res.json(cached);
  }

  const url = new URL("https://www.omdbapi.com/");
  url.searchParams.set("apikey", apiKey);
  if (imdbId) {
    url.searchParams.set("i", imdbId);
  } else {
    url.searchParams.set("t", title);
    if (/^\d{4}$/.test(year)) url.searchParams.set("y", year);
  }

  try {
    const response = await fetch(url);
    if (!response.ok) {
      return res.status(502).json({ error: "OMDb request failed." });
    }

    const data = await response.json();
    if (!data || data.Response === "False") {
      return res.status(404).json({ error: (data && data.Error) || "Title not found on OMDb." });
    }

    const ratings = Array.isArray(data.Ratings)
      ? data.Ratings.filter((r) => r && r.Source && r.Value).map((r) => ({
          source: String(r.Source),
          value: String(r.Value)
        }))
      : [];

    const payload = {
      imdbId: data.imdbID || imdbId || "",
      imdbRating: data.imdbRating && data.imdbRating !== "N/A" ? data.imdbRating : "",
      imdbVotes: data.imdbVotes && data.imdbVotes !== "N/A" ? data.imdbVotes : "",
      metascore: data.Metascore && data.Metascore !== "N/A" ? data.Metascore : "",
      rated: data.Rated && data.Rated !== "N/A" ? data.Rated : "",
      awards: data.Awards && data.Awards !== "N/A" ? data.Awards : "",
      ratings
    };

    setCached(cacheKey, payload);
    res.set("Cache-Control", "public, max-age=600");
    return res.json(payload);
  } catch (err) {
    return res.status(502).json({ error: "Unable to reach OMDb." });
  }
});

module.exports = router;
