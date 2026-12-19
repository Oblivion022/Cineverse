const ALLOWED_PATHS = [
  /^trending\/movie\/week$/,
  /^movie\/popular$/,
  /^movie\/top_rated$/,
  /^movie\/upcoming$/,
  /^search\/movie$/,
  /^discover\/movie$/,
  /^genre\/movie\/list$/,
  /^movie\/\d+$/
];

function isAllowedPath(path) {
  return ALLOWED_PATHS.some(function (pattern) {
    return pattern.test(path);
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/api/tmdb/")) {
      return env.ASSETS.fetch(request);
    }

    if (request.method !== "GET") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: {
          Allow: "GET"
        }
      });
    }

    if (!env.TMDB_READ_TOKEN) {
      return Response.json(
        {
          error: "Movie service is not configured."
        },
        {
          status: 500
        }
      );
    }

    const tmdbPath = url.pathname
      .slice("/api/tmdb/".length)
      .replace(/^\/+|\/+$/g, "");

    if (!isAllowedPath(tmdbPath)) {
      return Response.json(
        {
          error: "Endpoint not allowed."
        },
        {
          status: 404
        }
      );
    }

    const tmdbUrl = new URL(
      `https://api.themoviedb.org/3/${tmdbPath}`
    );

    url.searchParams.forEach(function (value, key) {
      if (key !== "api_key") {
        tmdbUrl.searchParams.append(key, value);
      }
    });

    try {
      const response = await fetch(tmdbUrl, {
        headers: {
          Authorization: `Bearer ${env.TMDB_READ_TOKEN}`,
          Accept: "application/json"
        }
      });

      const headers = new Headers();

      headers.set(
        "Content-Type",
        response.headers.get("Content-Type") ||
          "application/json"
      );

      headers.set(
        "X-Content-Type-Options",
        "nosniff"
      );

      if (response.ok) {
        headers.set(
          "Cache-Control",
          "public, max-age=60"
        );
      } else {
        headers.set(
          "Cache-Control",
          "no-store"
        );
      }

      return new Response(response.body, {
        status: response.status,
        headers: headers
      });
    } catch (error) {
      return Response.json(
        {
          error: "Unable to reach the movie service."
        },
        {
          status: 502
        }
      );
    }
  }
};