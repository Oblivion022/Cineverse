# Cineverse

A full-stack movie discovery and community review platform built with vanilla HTML, CSS, JavaScript, Node.js, Express, and MongoDB Atlas.

## Features
- **Movie Discovery (TMDB API)** — Browse trending, popular, top rated, upcoming, genres, search, and detailed film pages with trailers and full-color draggable Top Cast.
- **Ratings Across Sites (OMDb API)** — View IMDb, Rotten Tomatoes, Metacritic, certification, and awards badges alongside Cineverse community scores.
- **Community & Auth** — JWT + bcrypt authentication, 1–5 star ratings with hover preview, reviews (create/edit/delete/sort), likes, comments, and desktop profile picture upload.
- **Watchlist** — MongoDB-synced **My List** with automatic localStorage merge on sign-in.
- **Tickets & Vibe Chart** — District & BookMyShow links plus a dynamic genre breakdown donut chart.

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your credentials:
   ```env
   PORT=3000
   MONGODB_URI=your_mongodb_atlas_uri
   JWT_SECRET=your_random_secret
   JWT_EXPIRES_IN=7d
   TMDB_API_KEY=your_tmdb_v3_key
   OMDB_API_KEY=your_omdb_key
   ```
3. (Optional) Seed fictional demo content:
   ```bash
   npm run seed
   ```
4. Start the server:
   ```bash
   npm start
   ```
   Open `http://localhost:3000`.

## Author
Created and maintained by **Oblivion022**.
