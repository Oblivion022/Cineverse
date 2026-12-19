require("dotenv").config();

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const User = require("../models/User");
const Rating = require("../models/Rating");
const Review = require("../models/Review");
const Comment = require("../models/Comment");

// All demo accounts and content below are clearly fictional (isDemo: true).
const DEMO_USERS = [
  {
    username: "maya_reels",
    email: "maya.reels@demo.cinescope.local",
    avatarUrl: "https://api.dicebear.com/9.x/initials/svg?seed=MR&backgroundColor=e50914",
    bio: "Fictional demo critic — sci-fi, practical effects, and huge cinema screens."
  },
  {
    username: "devon_frames",
    email: "devon.frames@demo.cinescope.local",
    avatarUrl: "https://api.dicebear.com/9.x/initials/svg?seed=DF&backgroundColor=1d4ed8",
    bio: "Fictional demo member — pacing stickler who loves soundtracks."
  },
  {
    username: "priya_cuts",
    email: "priya.cuts@demo.cinescope.local",
    avatarUrl: "https://api.dicebear.com/9.x/initials/svg?seed=PC&backgroundColor=0f766e",
    bio: "Fictional demo reviewer — editing nerd and late-night movie watcher."
  },
  {
    username: "tomas_noir",
    email: "tomas.noir@demo.cinescope.local",
    avatarUrl: "https://api.dicebear.com/9.x/initials/svg?seed=TN&backgroundColor=7c3aed",
    bio: "Fictional demo viewer — moody lighting and villain arcs."
  },
  {
    username: "hana_screen",
    email: "hana.screen@demo.cinescope.local",
    avatarUrl: "https://api.dicebear.com/9.x/initials/svg?seed=HS&backgroundColor=b45309",
    bio: "Fictional demo cinephile — always chasing emotional payoffs."
  }
];

const DEMO_MOVIES = [
  {
    movieId: 157336,
    title: "Interstellar",
    ratings: { maya_reels: 5, devon_frames: 4, priya_cuts: 5, tomas_noir: 3, hana_screen: 5 },
    reviews: [
      {
        key: "interstellar-r1",
        author: "maya_reels",
        body: "The docking sequence alone is worth a full theater trip. Every time Zimmer's organ swells, the movie feels twice as large.",
        likes: ["devon_frames", "priya_cuts", "hana_screen"],
        comments: [
          { key: "interstellar-r1-c1", author: "priya_cuts", body: "That cut from total silence to the organ hit still gives me chills." },
          { key: "interstellar-r1-c2", author: "hana_screen", body: "Agreed — I saw it on a re-release and forgot to breathe during the spin." }
        ]
      },
      {
        key: "interstellar-r2",
        author: "devon_frames",
        body: "A few exposition scenes feel heavy on the first watch, but the father-daughter core holds everything together.",
        likes: ["maya_reels", "tomas_noir"],
        comments: [
          { key: "interstellar-r2-c1", author: "tomas_noir", body: "The video messages scene does way more work than the science lectures." },
          { key: "interstellar-r2-c2", author: "maya_reels", body: "Fair point, it lands even harder on a rewatch." },
          { key: "interstellar-r2-c3", author: "priya_cuts", body: "McConaughey sold every second of that scene." }
        ]
      },
      {
        key: "interstellar-r3",
        author: "tomas_noir",
        body: "Visually unforgettable, though the third act swings a bit too sentimental for my taste.",
        likes: ["devon_frames"]
      },
      {
        key: "interstellar-r4",
        author: "hana_screen",
        body: "One of the rare blockbusters that genuinely swings for awe and heartbreak at the same time.",
        likes: ["maya_reels", "priya_cuts"]
      }
    ]
  },
  {
    movieId: 27205,
    title: "Inception",
    ratings: { maya_reels: 5, devon_frames: 5, priya_cuts: 5, tomas_noir: 4, hana_screen: 4 },
    reviews: [
      {
        key: "inception-r1",
        author: "priya_cuts",
        body: "Cross-cutting four different dream timelines at different speeds while keeping the action crystal clear is an editing masterclass.",
        likes: ["maya_reels", "devon_frames", "tomas_noir", "hana_screen"],
        comments: [
          { key: "inception-r1-c1", author: "devon_frames", body: "The hallway fight synced to the falling van is still unreal." },
          { key: "inception-r1-c2", author: "tomas_noir", body: "It's basically a heist film that teaches its own rules on the fly." }
        ]
      },
      {
        key: "inception-r2",
        author: "tomas_noir",
        body: "The ending cut to black works specifically because it stops caring about the literal answer. Cobb just walked away.",
        likes: ["priya_cuts", "hana_screen"],
        comments: [
          { key: "inception-r2-c1", author: "hana_screen", body: "Yes! People argue about the top, but the point is he didn't stay to look." },
          { key: "inception-r2-c2", author: "maya_reels", body: "Best final frame of the 2010s." }
        ]
      },
      {
        key: "inception-r3",
        author: "devon_frames",
        body: "Still holds up over a decade later. Crisp pacing, zero wasted scenes, and a killer ensemble cast.",
        likes: ["maya_reels"]
      }
    ]
  },
  {
    movieId: 155,
    title: "The Dark Knight",
    ratings: { maya_reels: 5, devon_frames: 5, priya_cuts: 4, tomas_noir: 5, hana_screen: 4 },
    reviews: [
      {
        key: "tdk-r1",
        author: "tomas_noir",
        body: "It plays like a slick crime thriller that just happens to have Batman in it. The interrogation room scene is pure tension.",
        likes: ["maya_reels", "devon_frames", "priya_cuts"],
        comments: [
          { key: "tdk-r1-c1", author: "maya_reels", body: "The fluorescent lights coming up halfway through changed the whole mood." },
          { key: "tdk-r1-c2", author: "devon_frames", body: "Not a single wasted line in that dialogue." },
          { key: "tdk-r1-c3", author: "hana_screen", body: "Still the benchmark for comic-book antagonists." }
        ]
      },
      {
        key: "tdk-r2",
        author: "maya_reels",
        body: "The IMAX aspect-ratio shifts during the Hong Kong and truck-flip sequences are still breathtaking.",
        likes: ["tomas_noir", "priya_cuts"]
      },
      {
        key: "tdk-r3",
        author: "hana_screen",
        body: "Harvey Dent's arc hits harder every time I revisit it. A true tragedy buried inside a summer blockbuster.",
        likes: ["devon_frames", "tomas_noir"],
        comments: [
          { key: "tdk-r3-c1", author: "priya_cuts", body: "Aaron Eckhart is wildly underrated in this movie." },
          { key: "tdk-r3-c2", author: "tomas_noir", body: "100% — he carries the entire third act." }
        ]
      },
      {
        key: "tdk-r4",
        author: "priya_cuts",
        body: "Slightly busy in the final ferry sequence, yet the momentum never truly stalls.",
        likes: ["hana_screen"]
      }
    ]
  },
  {
    movieId: 438631,
    title: "Dune",
    ratings: { maya_reels: 5, devon_frames: 4, priya_cuts: 4, tomas_noir: 4, hana_screen: 5 },
    reviews: [
      {
        key: "dune-r1",
        author: "hana_screen",
        body: "Every frame looks like a painted monument. The sense of scale on Arrakis makes everything feel ancient and dangerous.",
        likes: ["maya_reels", "devon_frames", "tomas_noir"],
        comments: [
          { key: "dune-r1-c1", author: "maya_reels", body: "The ornithopters alone deserved every visual effects trophy." },
          { key: "dune-r1-c2", author: "devon_frames", body: "The sandworm reveal with the quiet build-up was perfection." }
        ]
      },
      {
        key: "dune-r2",
        author: "devon_frames",
        body: "Patient pacing pays off, though it unmistakably feels like the first half of a much larger story.",
        likes: ["priya_cuts"],
        comments: [
          { key: "dune-r2-c1", author: "priya_cuts", body: "Totally fair — watching it back-to-back with Part Two fixes that feeling." },
          { key: "dune-r2-c2", author: "hana_screen", body: "As a setup film, it still earns its runtime." }
        ]
      },
      {
        key: "dune-r3",
        author: "maya_reels",
        body: "Best sound design in modern sci-fi. The Voice and the shield hum rattle your ribs in the best way.",
        likes: ["hana_screen", "tomas_noir"]
      }
    ]
  },
  {
    movieId: 872585,
    title: "Oppenheimer",
    ratings: { maya_reels: 5, devon_frames: 5, priya_cuts: 5, tomas_noir: 4, hana_screen: 4 },
    reviews: [
      {
        key: "oppenheimer-r1",
        author: "devon_frames",
        body: "A three-hour biographical drama edited like a ticking-clock thriller. Ludwig Göransson's score never lets up.",
        likes: ["maya_reels", "priya_cuts", "hana_screen"],
        comments: [
          { key: "oppenheimer-r1-c1", author: "priya_cuts", body: "'Can You Hear the Music' is one of the best montage cues I've ever seen." },
          { key: "oppenheimer-r1-c2", author: "tomas_noir", body: "The pacing makes three hours feel like ninety minutes." }
        ]
      },
      {
        key: "oppenheimer-r2",
        author: "maya_reels",
        body: "The Trinity test cutting to dead silence before the shockwave hits is pure cinema restraint.",
        likes: ["devon_frames", "tomas_noir"],
        comments: [
          { key: "oppenheimer-r2-c1", author: "hana_screen", body: "The auditorium scene right after rattled me even more." },
          { key: "oppenheimer-r2-c2", author: "devon_frames", body: "That stomping sound design was unforgettable." }
        ]
      },
      {
        key: "oppenheimer-r3",
        author: "priya_cuts",
        body: "Cillian Murphy and Robert Downey Jr. anchor the whole film with razor-sharp contrast.",
        likes: ["maya_reels", "hana_screen"]
      },
      {
        key: "oppenheimer-r4",
        author: "tomas_noir",
        body: "Dense with names in the first hour, but the final courtroom stretch pulls every thread together cleanly.",
        likes: ["priya_cuts"]
      }
    ]
  }
];

async function run() {
  const uri = (process.env.MONGODB_URI || "").trim();
  if (!uri) {
    console.error("[seed] MONGODB_URI is not set in .env. Aborting.");
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log("[seed] Connected to MongoDB.");

  const passwordHash = await bcrypt.hash("DemoPass!2026", 10);
  const userMap = new Map();

  for (const spec of DEMO_USERS) {
    const user = await User.findOneAndUpdate(
      { email: spec.email },
      {
        $setOnInsert: {
          username: spec.username,
          usernameLower: spec.username.toLowerCase(),
          email: spec.email,
          passwordHash,
          avatarUrl: spec.avatarUrl,
          bio: spec.bio,
          isDemo: true
        }
      },
      { upsert: true, new: true }
    );
    userMap.set(spec.username, user);
  }

  let ratingsSeeded = 0;
  let reviewsSeeded = 0;
  let commentsSeeded = 0;

  for (const movie of DEMO_MOVIES) {
    // Ratings (never overwrite genuine user ratings; demo users are unique)
    for (const [username, score] of Object.entries(movie.ratings)) {
      const user = userMap.get(username);
      if (!user) continue;
      const res = await Rating.updateOne(
        { movieId: movie.movieId, userId: user._id },
        { $setOnInsert: { score, isDemo: true } },
        { upsert: true }
      );
      if (res.upsertedCount) ratingsSeeded += 1;
    }

    // Reviews & comments
    for (const rSpec of movie.reviews) {
      const author = userMap.get(rSpec.author);
      if (!author) continue;

      const likeIds = (rSpec.likes || [])
        .map((name) => userMap.get(name))
        .filter(Boolean)
        .map((u) => u._id);

      const existingReview = await Review.findOne({ seedKey: rSpec.key });
      let review = existingReview;
      if (!review) {
        review = await Review.create({
          movieId: movie.movieId,
          userId: author._id,
          body: rSpec.body,
          likes: likeIds,
          isDemo: true,
          seedKey: rSpec.key
        });
        reviewsSeeded += 1;
      }

      for (const cSpec of rSpec.comments || []) {
        const cAuthor = userMap.get(cSpec.author);
        if (!cAuthor) continue;
        const cRes = await Comment.updateOne(
          { seedKey: cSpec.key },
          {
            $setOnInsert: {
              reviewId: review._id,
              userId: cAuthor._id,
              body: cSpec.body,
              isDemo: true,
              seedKey: cSpec.key
            }
          },
          { upsert: true }
        );
        if (cRes.upsertedCount) commentsSeeded += 1;
      }
    }
  }

  console.log(
    `[seed] Done. Demo users: ${userMap.size}, new ratings: ${ratingsSeeded}, new reviews: ${reviewsSeeded}, new comments: ${commentsSeeded}.`
  );
  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error("[seed] Failed:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
