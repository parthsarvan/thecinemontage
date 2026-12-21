import fs from "fs";
import path from "path";

const outDir = path.join(process.cwd(), "public", "posters");
fs.mkdirSync(outDir, { recursive: true });

const POSTERS = [
  {
    slug: "dune-part-two-2024",
    title: "DUNE",
    subtitle: "PART TWO",
    year: "2024",
    tagline: "LONG LIVE THE FIGHTERS",
    cast: "CHALAMET • ZENDAYA • FERGUSON",
    palette: ["#1b0d05", "#8a3c12", "#f5a623", "#fde68a"],
    motif: "sun",
  },
  {
    slug: "interstellar-2014",
    title: "INTERSTELLAR",
    subtitle: "IMAX EDITION",
    year: "2014",
    tagline: "MANKIND WAS BORN ON EARTH",
    cast: "MCCONAUGHEY • HATHAWAY • CHASTAIN",
    palette: ["#040712", "#102347", "#38bdf8", "#fef08a"],
    motif: "rings",
  },
  {
    slug: "12th-fail-2023",
    title: "12TH FAIL",
    subtitle: "RESTART",
    year: "2023",
    tagline: "NEVER STOP BEGINNING AGAIN",
    cast: "VIKRANT MASSEY • MEDHA SHANKR",
    palette: ["#1a1109", "#5c3415", "#f59e0b", "#fef3c7"],
    motif: "horizon",
  },
  {
    slug: "oppenheimer-2023",
    title: "OPPENHEIMER",
    subtitle: "70MM IMAX",
    year: "2023",
    tagline: "THE WORLD FOREVER CHANGES",
    cast: "CILLIAN MURPHY • BLUNT • DOWNEY JR.",
    palette: ["#140603", "#7c1d0b", "#f97316", "#fde047"],
    motif: "burst",
  },
  {
    slug: "kill-2024",
    title: "KILL",
    subtitle: "MIDNIGHT EXPRESS",
    year: "2024",
    tagline: "NO STOPS. NO MERCY.",
    cast: "LAKSHYA • RAGHAV JUYAL • TANYA MANIKTALA",
    palette: ["#120307", "#6b0b1a", "#ef4444", "#fca5a5"],
    motif: "slash",
  },
  {
    slug: "stree-2-2024",
    title: "STREE 2",
    subtitle: "SARKATE KA AATANK",
    year: "2024",
    tagline: "OH STREE RAKSHA KARNA",
    cast: "SHRADDHA KAPOOR • RAJKUMMAR RAO",
    palette: ["#0e0717", "#4c1d95", "#c026d3", "#f5d0fe"],
    motif: "moon",
  },
  {
    slug: "the-fall-guy-2024",
    title: "THE FALL GUY",
    subtitle: "ACTION COMEDY",
    year: "2024",
    tagline: "FALL HARD. RISE LOUDER.",
    cast: "RYAN GOSLING • EMILY BLUNT",
    palette: ["#071521", "#0f4c75", "#fb923c", "#fde68a"],
    motif: "diagonal",
  },
  {
    slug: "bade-miyan-chote-miyan-2024",
    title: "BADE MIYAN",
    subtitle: "CHOTE MIYAN",
    year: "2024",
    tagline: "DOUBLE TROUBLE",
    cast: "AKSHAY KUMAR • TIGER SHROFF",
    palette: ["#121318", "#3b3f4c", "#94a3b8", "#e2e8f0"],
    motif: "slash",
  },
  {
    slug: "severance-2022",
    title: "SEVERANCE",
    subtitle: "ORIGINAL SERIES",
    year: "2022",
    tagline: "THERE'S MORE TO WORK THAN LIFE",
    cast: "ADAM SCOTT • BRITT LOWER • TURTURRO",
    palette: ["#041214", "#0e4d57", "#2dd4bf", "#ccfbf1"],
    motif: "grid",
  },
  {
    slug: "shogun-2024",
    title: "SHŌGUN",
    subtitle: "LIMITED SERIES",
    year: "2024",
    tagline: "AN ERA OF WAR AND HONOR",
    cast: "HIROYUKI SANADA • COSMO JARVIS • ANNA SAWAI",
    palette: ["#160806", "#7a1f16", "#d97706", "#fef08a"],
    motif: "sun",
  },
  {
    slug: "panchayat-2020",
    title: "PANCHAYAT",
    subtitle: "PHULERA CHRONICLES",
    year: "2020",
    tagline: "SMALL VILLAGE. BIG HEART.",
    cast: "JITENDRA KUMAR • NEENA GUPTA • RAGHUBIR YADAV",
    palette: ["#0b1a10", "#1e5631", "#eab308", "#fef9c3"],
    motif: "horizon",
  },
  {
    slug: "the-idol-2023",
    title: "THE IDOL",
    subtitle: "DRAMA SERIES",
    year: "2023",
    tagline: "ALL GLITTER. NO SIGNAL.",
    cast: "LILY-ROSE DEPP • ABEL TESFAYE",
    palette: ["#140511", "#581c4f", "#f43f5e", "#fbcfe8"],
    motif: "rings",
  },
];

function escapeXml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildMotif(motif, c2, c3, width, height) {
  const cx = width / 2;
  const cy = height * 0.42;
  switch (motif) {
    case "sun":
      return `
        <circle cx="${cx}" cy="${cy}" r="${Math.min(width, height) * 0.28}" fill="${c2}" opacity="0.55" />
        <circle cx="${cx}" cy="${cy}" r="${Math.min(width, height) * 0.19}" fill="${c3}" opacity="0.85" />
        <path d="M 0 ${height * 0.65} Q ${width * 0.35} ${height * 0.56} ${width} ${height * 0.67} L ${width} ${height} L 0 ${height} Z" fill="#06070a" opacity="0.65" />
      `;
    case "rings":
      return `
        <ellipse cx="${cx}" cy="${cy}" rx="${width * 0.42}" ry="${height * 0.08}" fill="none" stroke="${c3}" stroke-width="4" opacity="0.65" transform="rotate(-18 ${cx} ${cy})" />
        <ellipse cx="${cx}" cy="${cy}" rx="${width * 0.33}" ry="${height * 0.055}" fill="none" stroke="${c2}" stroke-width="10" opacity="0.45" transform="rotate(-18 ${cx} ${cy})" />
        <circle cx="${cx}" cy="${cy}" r="${Math.min(width, height) * 0.13}" fill="#03050a" stroke="${c3}" stroke-width="3" />
      `;
    case "burst":
      return `
        <circle cx="${cx}" cy="${cy}" r="${Math.min(width, height) * 0.34}" fill="${c2}" opacity="0.32" />
        <circle cx="${cx}" cy="${cy}" r="${Math.min(width, height) * 0.21}" fill="${c3}" opacity="0.7" />
        <line x1="0" y1="${cy}" x2="${width}" y2="${cy}" stroke="${c3}" stroke-width="1.5" opacity="0.55" />
        <line x1="${cx}" y1="0" x2="${cx}" y2="${height}" stroke="${c3}" stroke-width="1.5" opacity="0.35" />
      `;
    case "slash":
      return `
        <polygon points="${width * 0.15},0 ${width * 0.45},0 ${width * 0.85},${height} ${width * 0.55},${height}" fill="${c2}" opacity="0.4" />
        <line x1="${width * 0.2}" y1="${height * 0.15}" x2="${width * 0.8}" y2="${height * 0.72}" stroke="${c3}" stroke-width="5" opacity="0.8" />
      `;
    case "moon":
      return `
        <circle cx="${cx}" cy="${cy * 0.88}" r="${Math.min(width, height) * 0.22}" fill="${c3}" opacity="0.82" />
        <circle cx="${cx + 38}" cy="${cy * 0.84}" r="${Math.min(width, height) * 0.19}" fill="#0e0717" opacity="0.92" />
      `;
    case "grid":
      return `
        <g stroke="${c2}" stroke-width="1.2" opacity="0.45">
          <line x1="${width * 0.25}" y1="0" x2="${width * 0.25}" y2="${height}" />
          <line x1="${width * 0.5}" y1="0" x2="${width * 0.5}" y2="${height}" />
          <line x1="${width * 0.75}" y1="0" x2="${width * 0.75}" y2="${height}" />
          <line x1="0" y1="${height * 0.25}" x2="${width}" y2="${height * 0.25}" />
          <line x1="0" y1="${height * 0.5}" x2="${width}" y2="${height * 0.5}" />
          <line x1="0" y1="${height * 0.75}" x2="${width}" y2="${height * 0.75}" />
        </g>
        <rect x="${cx - 70}" y="${cy - 95}" width="140" height="190" rx="8" fill="none" stroke="${c3}" stroke-width="3" opacity="0.85" />
      `;
    case "diagonal":
      return `
        <polygon points="0,${height * 0.55} ${width},${height * 0.25} ${width},${height * 0.48} 0,${height * 0.78}" fill="${c2}" opacity="0.55" />
        <polygon points="0,${height * 0.62} ${width},${height * 0.32} ${width},${height * 0.36} 0,${height * 0.66}" fill="${c3}" opacity="0.85" />
      `;
    default:
      return `
        <circle cx="${cx}" cy="${height * 0.5}" r="${Math.min(width, height) * 0.26}" fill="${c2}" opacity="0.55" />
        <rect x="0" y="${height * 0.58}" width="${width}" height="${height * 0.42}" fill="#070a08" opacity="0.72" />
        <line x1="0" y1="${height * 0.58}" x2="${width}" y2="${height * 0.58}" stroke="${c3}" stroke-width="2" opacity="0.7" />
      `;
  }
}

function generatePosterSvg(item) {
  const [c0, c1, c2, c3] = item.palette;
  const w = 600;
  const h = 900;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c0}" />
      <stop offset="52%" stop-color="${c1}" />
      <stop offset="100%" stop-color="#06070b" />
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="55%">
      <stop offset="0%" stop-color="${c2}" stop-opacity="0.45" />
      <stop offset="100%" stop-color="${c0}" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#05060a" stop-opacity="0.35" />
      <stop offset="45%" stop-color="#05060a" stop-opacity="0.05" />
      <stop offset="100%" stop-color="#05060a" stop-opacity="0.95" />
    </linearGradient>
  </defs>

  <rect width="${w}" height="${h}" fill="url(#bg)" />
  <rect width="${w}" height="${h}" fill="url(#glow)" />
  ${buildMotif(item.motif, c2, c3, w, h)}
  <rect width="${w}" height="${h}" fill="url(#fade)" />
  <rect x="22" y="22" width="${w - 44}" height="${h - 44}" rx="14" fill="none" stroke="${c3}" stroke-opacity="0.22" stroke-width="1.5" />

  <text x="${w / 2}" y="72" text-anchor="middle" fill="${c3}" font-family="-apple-system, Helvetica, Arial, sans-serif" font-size="15" font-weight="700" letter-spacing="5" opacity="0.85">${escapeXml(item.tagline)}</text>

  <text x="${w / 2}" y="695" text-anchor="middle" fill="#ffffff" font-family="-apple-system, Helvetica, Arial, sans-serif" font-size="56" font-weight="900" letter-spacing="3">${escapeXml(item.title)}</text>
  <text x="${w / 2}" y="736" text-anchor="middle" fill="${c3}" font-family="-apple-system, Helvetica, Arial, sans-serif" font-size="20" font-weight="800" letter-spacing="8">${escapeXml(item.subtitle)}</text>

  <line x1="180" y1="766" x2="420" y2="766" stroke="${c3}" stroke-opacity="0.35" stroke-width="1.5" />
  <text x="${w / 2}" y="805" text-anchor="middle" fill="#d4d4d8" font-family="-apple-system, Helvetica, Arial, sans-serif" font-size="14" font-weight="600" letter-spacing="2.5">${escapeXml(item.cast)}</text>
  <text x="${w / 2}" y="844" text-anchor="middle" fill="#a1a1aa" font-family="-apple-system, Helvetica, Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="4">${escapeXml(item.year)} • THECINEMONTAGE</text>
</svg>`;
}

function generateBackdropSvg(item) {
  const [c0, c1, c2, c3] = item.palette;
  const w = 1600;
  const h = 900;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c0}" />
      <stop offset="55%" stop-color="${c1}" />
      <stop offset="100%" stop-color="#05060a" />
    </linearGradient>
    <radialGradient id="glow" cx="72%" cy="42%" r="55%">
      <stop offset="0%" stop-color="${c2}" stop-opacity="0.55" />
      <stop offset="100%" stop-color="${c0}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)" />
  <rect width="${w}" height="${h}" fill="url(#glow)" />
  <g transform="translate(320, 0)">
    ${buildMotif(item.motif, c2, c3, w, h)}
  </g>
</svg>`;
}

for (const item of POSTERS) {
  fs.writeFileSync(
    path.join(outDir, `${item.slug}.svg`),
    generatePosterSvg(item),
    "utf8"
  );
  fs.writeFileSync(
    path.join(outDir, `${item.slug}-backdrop.svg`),
    generateBackdropSvg(item),
    "utf8"
  );
}

console.log(`Generated ${POSTERS.length * 2} cinema poster & backdrop SVGs.`);
