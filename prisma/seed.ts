import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  computeFoundersCutFromPlatforms,
  snapToSteppedScale,
} from "../src/lib/scoring";

const prisma = new PrismaClient();

const SEED_TITLES = [
  {
    slug: "dune-part-two-2024",
    title: "Dune: Part Two",
    type: "MOVIE" as const,
    releaseYear: 2024,
    runtime: "2h 46m",
    language: "English",
    genres: ["Sci-Fi", "Adventure", "Epic"],
    castMembers: [
      "Timothée Chalamet",
      "Zendaya",
      "Rebecca Ferguson",
      "Javier Bardem",
      "Austin Butler",
    ],
    intro:
      "Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family. A seismic sci-fi opera built for the biggest screen and loudest sound system you can find.",
    posterUrl: "/posters/dune-part-two-2024.svg",
    backdropUrl: "/posters/dune-part-two-2024-backdrop.svg",
    isFeatured: true,
    isPersonalReview: true,
    foundersCutReview:
      "Pure theatrical cinema at its absolute peak. Denis Villeneuve and Hans Zimmer turn every frame into a physical event—if you have access to IMAX or Dolby Atmos, do not settle for anything smaller.",
    platforms: {
      imdbScore: 8.5,
      rottenTomatoesScore: 92,
      toiScore: 4.5,
      letterboxdScore: 4.4,
      justWatchScore: 91,
      traktScore: 85,
      bollywoodHungamaScore: null,
      moctaleScore: 93,
    },
  },
  {
    slug: "interstellar-2014",
    title: "Interstellar",
    type: "MOVIE" as const,
    releaseYear: 2014,
    runtime: "2h 49m",
    language: "English",
    genres: ["Sci-Fi", "Drama", "Adventure"],
    castMembers: [
      "Matthew McConaughey",
      "Anne Hathaway",
      "Jessica Chastain",
      "Michael Caine",
    ],
    intro:
      "When Earth becomes uninhabitable in the future, a former NASA pilot leads an expedition through a wormhole near Saturn in search of a new home for humanity.",
    posterUrl: "/posters/interstellar-2014.svg",
    backdropUrl: "/posters/interstellar-2014-backdrop.svg",
    isFeatured: true,
    isPersonalReview: false,
    foundersCutReview:
      "An emotional sci-fi landmark whose docking sequence and organ score still shake theater seats a decade later.",
    platforms: {
      imdbScore: 8.7,
      rottenTomatoesScore: 73,
      toiScore: 4.5,
      letterboxdScore: 4.4,
      justWatchScore: 94,
      traktScore: 88,
      bollywoodHungamaScore: null,
      moctaleScore: 95,
    },
  },
  {
    slug: "12th-fail-2023",
    title: "12th Fail",
    type: "MOVIE" as const,
    releaseYear: 2023,
    runtime: "2h 27m",
    language: "Hindi",
    genres: ["Biography", "Drama", "Inspirational"],
    castMembers: ["Vikrant Massey", "Medha Shankr", "Anant V Joshi", "Anshumaan Pushkar"],
    intro:
      "Inspired by a real-life story, Manoj Kumar Sharma restarts his academic journey from the ground up to attempt one of the toughest competitive exams in the world.",
    posterUrl: "/posters/12th-fail-2023.svg",
    backdropUrl: "/posters/12th-fail-2023-backdrop.svg",
    isFeatured: true,
    isPersonalReview: true,
    foundersCutReview:
      "Zero melodrama, all heart. Vikrant Massey delivers a career-defining performance that makes you root for every single chapter.",
    platforms: {
      imdbScore: 8.8,
      rottenTomatoesScore: 91,
      toiScore: 4.0,
      letterboxdScore: 4.1,
      justWatchScore: 90,
      traktScore: 84,
      bollywoodHungamaScore: 4.0,
      moctaleScore: 94,
    },
  },
  {
    slug: "oppenheimer-2023",
    title: "Oppenheimer",
    type: "MOVIE" as const,
    releaseYear: 2023,
    runtime: "3h 00m",
    language: "English",
    genres: ["Biography", "Drama", "History"],
    castMembers: [
      "Cillian Murphy",
      "Emily Blunt",
      "Robert Downey Jr.",
      "Matt Damon",
    ],
    intro:
      "The gripping portrait of theoretical physicist J. Robert Oppenheimer and the high-stakes race to develop the first atomic weapon during World War II.",
    posterUrl: "/posters/oppenheimer-2023.svg",
    backdropUrl: "/posters/oppenheimer-2023-backdrop.svg",
    isFeatured: false,
    isPersonalReview: false,
    foundersCutReview: null,
    platforms: {
      imdbScore: 8.3,
      rottenTomatoesScore: 93,
      toiScore: 4.5,
      letterboxdScore: 4.2,
      justWatchScore: 89,
      traktScore: 83,
      bollywoodHungamaScore: 4.5,
      moctaleScore: 90,
    },
  },
  {
    slug: "kill-2024",
    title: "Kill",
    type: "MOVIE" as const,
    releaseYear: 2024,
    runtime: "1h 45m",
    language: "Hindi",
    genres: ["Action", "Thriller"],
    castMembers: ["Lakshya", "Raghav Juyal", "Tanya Maniktala", "Ashish Vidyarthi"],
    intro:
      "When an army commando boards an overnight express train to New Delhi to stop his true love's arranged marriage, a ruthless gang of bandits turns the train into a relentless combat arena.",
    posterUrl: "/posters/kill-2024.svg",
    backdropUrl: "/posters/kill-2024-backdrop.svg",
    isFeatured: false,
    isPersonalReview: false,
    foundersCutReview:
      "Tight, ferocious close-quarters choreography that never wastes a single minute of its crisp runtime.",
    platforms: {
      imdbScore: 7.6,
      rottenTomatoesScore: 89,
      toiScore: 3.5,
      letterboxdScore: 3.6,
      justWatchScore: 78,
      traktScore: 75,
      bollywoodHungamaScore: 3.5,
      moctaleScore: 82,
    },
  },
  {
    slug: "stree-2-2024",
    title: "Stree 2",
    type: "MOVIE" as const,
    releaseYear: 2024,
    runtime: "2h 27m",
    language: "Hindi",
    genres: ["Horror", "Comedy"],
    castMembers: [
      "Shraddha Kapoor",
      "Rajkummar Rao",
      "Pankaj Tripathi",
      "Abhishek Banerjee",
      "Aparshakti Khurana",
    ],
    intro:
      "The town of Chanderi faces a brand-new supernatural terror named Sarkata, forcing Vicky and his eccentric crew to reunite for another laugh-out-loud spooky mission.",
    posterUrl: "/posters/stree-2-2024.svg",
    backdropUrl: "/posters/stree-2-2024-backdrop.svg",
    isFeatured: false,
    isPersonalReview: false,
    foundersCutReview: null,
    platforms: {
      imdbScore: 7.0,
      rottenTomatoesScore: 70,
      toiScore: 3.5,
      letterboxdScore: 3.2,
      justWatchScore: 74,
      traktScore: 71,
      bollywoodHungamaScore: 4.5,
      moctaleScore: 76,
    },
  },
  {
    slug: "the-fall-guy-2024",
    title: "The Fall Guy",
    type: "MOVIE" as const,
    releaseYear: 2024,
    runtime: "2h 06m",
    language: "English",
    genres: ["Action", "Comedy", "Romance"],
    castMembers: ["Ryan Gosling", "Emily Blunt", "Aaron Taylor-Johnson", "Hannah Waddingham"],
    intro:
      "A battered stuntman returns to a chaotic film set to win back the director he loves—only to get tangled in a conspiracy when the movie's lead star mysteriously disappears.",
    posterUrl: "/posters/the-fall-guy-2024.svg",
    backdropUrl: "/posters/the-fall-guy-2024-backdrop.svg",
    isFeatured: false,
    isPersonalReview: false,
    foundersCutReview: null,
    platforms: {
      imdbScore: 6.9,
      rottenTomatoesScore: 81,
      toiScore: 3.0,
      letterboxdScore: 3.4,
      justWatchScore: 72,
      traktScore: 72,
      bollywoodHungamaScore: null,
      moctaleScore: 68,
    },
  },
  {
    slug: "bade-miyan-chote-miyan-2024",
    title: "Bade Miyan Chote Miyan",
    type: "MOVIE" as const,
    releaseYear: 2024,
    runtime: "2h 44m",
    language: "Hindi",
    genres: ["Action", "Thriller"],
    castMembers: ["Akshay Kumar", "Tiger Shroff", "Prithviraj Sukumaran", "Manushi Chhillar"],
    intro:
      "Two elite soldiers with clashing personalities are forced to team up across international locations to recover a stolen weapon from a masked adversary.",
    posterUrl: "/posters/bade-miyan-chote-miyan-2024.svg",
    backdropUrl: "/posters/bade-miyan-chote-miyan-2024-backdrop.svg",
    isFeatured: false,
    isPersonalReview: false,
    foundersCutReview: null,
    platforms: {
      imdbScore: 4.0,
      rottenTomatoesScore: 22,
      toiScore: 2.0,
      letterboxdScore: 1.5,
      justWatchScore: 35,
      traktScore: 41,
      bollywoodHungamaScore: 2.0,
      moctaleScore: 28,
    },
  },
  {
    slug: "severance-2022",
    title: "Severance",
    type: "TV_SERIES" as const,
    releaseYear: 2022,
    runtime: "2 Seasons",
    language: "English",
    genres: ["Sci-Fi", "Thriller", "Mystery"],
    castMembers: ["Adam Scott", "Britt Lower", "Zach Cherry", "John Turturro", "Tramell Tillman"],
    intro:
      "Mark leads a team of office workers at Lumon Industries whose memories have been surgically divided between their work and personal lives—until an eerie mystery cracks the wall between both worlds.",
    posterUrl: "/posters/severance-2022.svg",
    backdropUrl: "/posters/severance-2022-backdrop.svg",
    isFeatured: true,
    isPersonalReview: true,
    foundersCutReview:
      "Razor-sharp production design, hypnotic suspense, and one of the greatest season finales in modern television. Watch it in 4K with zero distractions.",
    platforms: {
      imdbScore: 8.7,
      rottenTomatoesScore: 97,
      toiScore: 4.5,
      letterboxdScore: null,
      justWatchScore: 93,
      traktScore: 86,
      bollywoodHungamaScore: null,
      moctaleScore: 94,
    },
  },
  {
    slug: "shogun-2024",
    title: "Shōgun",
    type: "TV_SERIES" as const,
    releaseYear: 2024,
    runtime: "1 Season",
    language: "Japanese / English",
    genres: ["Drama", "History", "War"],
    castMembers: ["Hiroyuki Sanada", "Cosmo Jarvis", "Anna Sawai", "Tadanobu Asano"],
    intro:
      "Set in feudal Japan in the year 1600, Lord Yoshii Toranaga fights for survival as his political rivals unite against him and a shipwrecked European navigator arrives with secrets that could tip the balance of power.",
    posterUrl: "/posters/shogun-2024.svg",
    backdropUrl: "/posters/shogun-2024-backdrop.svg",
    isFeatured: false,
    isPersonalReview: false,
    foundersCutReview: null,
    platforms: {
      imdbScore: 8.6,
      rottenTomatoesScore: 99,
      toiScore: 4.5,
      letterboxdScore: null,
      justWatchScore: 92,
      traktScore: 85,
      bollywoodHungamaScore: null,
      moctaleScore: 92,
    },
  },
  {
    slug: "panchayat-2020",
    title: "Panchayat",
    type: "TV_SERIES" as const,
    releaseYear: 2020,
    runtime: "3 Seasons",
    language: "Hindi",
    genres: ["Comedy", "Drama"],
    castMembers: ["Jitendra Kumar", "Neena Gupta", "Raghubir Yadav", "Faisal Malik", "Chandan Roy"],
    intro:
      "An engineering graduate reluctantly accepts a low-paying job as secretary of a rural Panchayat office in Phulera, slowly discovering warmth, humor, and unexpected purpose in village life.",
    posterUrl: "/posters/panchayat-2020.svg",
    backdropUrl: "/posters/panchayat-2020-backdrop.svg",
    isFeatured: false,
    isPersonalReview: false,
    foundersCutReview:
      "Comfort television at its finest—effortless performances, grounded humor, and writing that respects its audience.",
    platforms: {
      imdbScore: 9.0,
      rottenTomatoesScore: 86,
      toiScore: 4.0,
      letterboxdScore: null,
      justWatchScore: 88,
      traktScore: 82,
      bollywoodHungamaScore: 4.0,
      moctaleScore: 90,
    },
  },
  {
    slug: "the-idol-2023",
    title: "The Idol",
    type: "TV_SERIES" as const,
    releaseYear: 2023,
    runtime: "1 Season",
    language: "English",
    genres: ["Drama", "Music"],
    castMembers: ["Lily-Rose Depp", "Abel Tesfaye", "Suzanna Son", "Troye Sivan"],
    intro:
      "After a nervous breakdown derails her tour, a rising pop star enters a volatile creative relationship with a self-help guru and club impresario.",
    posterUrl: "/posters/the-idol-2023.svg",
    backdropUrl: "/posters/the-idol-2023-backdrop.svg",
    isFeatured: false,
    isPersonalReview: false,
    foundersCutReview: null,
    platforms: {
      imdbScore: 4.8,
      rottenTomatoesScore: 19,
      toiScore: 2.0,
      letterboxdScore: 1.7,
      justWatchScore: 34,
      traktScore: 45,
      bollywoodHungamaScore: null,
      moctaleScore: 24,
    },
  },
];

async function main() {
  console.log("Seeding theCineMontage database...");

  const adminHash = await bcrypt.hash("Founder@123", 10);
  const memberHash = await bcrypt.hash("Member@123", 10);

  const founder = await prisma.user.upsert({
    where: { email: "founder@thecinemontage.com" },
    update: { role: "ADMIN" },
    create: {
      email: "founder@thecinemontage.com",
      name: "The Founder",
      passwordHash: adminHash,
      role: "ADMIN",
    },
  });

  const aarav = await prisma.user.upsert({
    where: { email: "aarav@example.com" },
    update: {},
    create: {
      email: "aarav@example.com",
      name: "Aarav Mehta",
      passwordHash: memberHash,
      role: "MEMBER",
    },
  });

  const maya = await prisma.user.upsert({
    where: { email: "maya@example.com" },
    update: {},
    create: {
      email: "maya@example.com",
      name: "Maya Lin",
      passwordHash: memberHash,
      role: "MEMBER",
    },
  });

  const createdBySlug = new Map<string, string>();

  for (const item of SEED_TITLES) {
    const computed = computeFoundersCutFromPlatforms(item.platforms);
    const foundersCutScore = computed ? computed.snappedScore : 3.5;

    const record = await prisma.title.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        type: item.type,
        releaseYear: item.releaseYear,
        runtime: item.runtime,
        language: item.language,
        genres: item.genres,
        castMembers: item.castMembers,
        intro: item.intro,
        posterUrl: item.posterUrl,
        backdropUrl: item.backdropUrl,
        isFeatured: item.isFeatured,
        isPersonalReview: item.isPersonalReview,
        foundersCutScore,
        foundersCutReview: item.foundersCutReview,
        ...item.platforms,
      },
      create: {
        slug: item.slug,
        title: item.title,
        type: item.type,
        releaseYear: item.releaseYear,
        runtime: item.runtime,
        language: item.language,
        genres: item.genres,
        castMembers: item.castMembers,
        intro: item.intro,
        posterUrl: item.posterUrl,
        backdropUrl: item.backdropUrl,
        isFeatured: item.isFeatured,
        isPersonalReview: item.isPersonalReview,
        foundersCutScore,
        foundersCutReview: item.foundersCutReview,
        ...item.platforms,
      },
    });
    createdBySlug.set(record.slug, record.id);
  }

  // Seed initial public "The Room" reviews
  const sampleReviews = [
    {
      slug: "dune-part-two-2024",
      userId: aarav.id,
      score: 4.7,
      comment:
        "Watched in IMAX and my jaw was on the floor during the sandworm sequence. Easily one of the best theater experiences in years.",
    },
    {
      slug: "dune-part-two-2024",
      userId: maya.id,
      score: 4.5,
      comment:
        "Incredible sound design and scale. Definitely a Dolby/IMAX mandatory watch.",
    },
    {
      slug: "12th-fail-2023",
      userId: aarav.id,
      score: 4.5,
      comment:
        "Walked in with moderate expectations and left completely inspired. Authentic storytelling.",
    },
    {
      slug: "severance-2022",
      userId: maya.id,
      score: 4.7,
      comment:
        "Binged the entire season over two nights on my 4K TV. Every episode ends on an unforgettable cliffhanger.",
    },
    {
      slug: "kill-2024",
      userId: aarav.id,
      score: 3.7,
      comment:
        "Relentless action choreography—absolutely worth catching on a big screen with a lively crowd.",
    },
    {
      slug: "the-fall-guy-2024",
      userId: maya.id,
      score: 3.3,
      comment:
        "Super charming chemistry between Ryan Gosling and Emily Blunt. Fun weekend movie night pick.",
    },
  ];

  const touchedTitles = new Set<string>();
  for (const rev of sampleReviews) {
    const titleId = createdBySlug.get(rev.slug);
    if (!titleId) continue;
    await prisma.roomReview.upsert({
      where: {
        titleId_userId_seasonNumber: {
          titleId,
          userId: rev.userId,
          seasonNumber: 0,
        },
      },
      update: { score: rev.score, comment: rev.comment },
      create: {
        titleId,
        userId: rev.userId,
        seasonNumber: 0,
        score: rev.score,
        comment: rev.comment,
      },
    });
    touchedTitles.add(titleId);
  }

  // Recalculate Room scores for seeded titles
  for (const titleId of touchedTitles) {
    const reviews = await prisma.roomReview.findMany({
      where: { titleId },
      select: { score: true },
    });
    const avg =
      reviews.reduce((sum, r) => sum + r.score, 0) / Math.max(1, reviews.length);
    await prisma.title.update({
      where: { id: titleId },
      data: {
        roomScore: snapToSteppedScale(avg),
        roomReviewCount: reviews.length,
      },
    });
  }

  console.log(
    `Seeded ${SEED_TITLES.length} titles, founder (${founder.email}), and ${sampleReviews.length} Room reviews.`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
