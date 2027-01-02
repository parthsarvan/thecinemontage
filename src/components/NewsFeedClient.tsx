"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  ChevronRight,
  Clock,
  Film,
  Flame,
  Newspaper,
  Search,
  Sparkles,
  Star,
  Tv,
  Users,
  X,
} from "lucide-react";
import type {
  ConcreteNewsCategory,
  MatchedTitleInfo,
  NewsCategoryKey,
  NewsCategoryMeta,
  NewsSectionBriefing,
  NewsSpotlightCluster,
  NewsTopicTag,
  PaginatedNewsResult,
  PublicNewsItem,
} from "@/lib/news";
import { formatScore } from "@/lib/scoring";

interface NewsFeedClientProps {
  initialData: PaginatedNewsResult;
  categories: NewsCategoryMeta[];
  watchlistTitleIds?: string[];
  trackingTitleIds?: string[];
}

const CATEGORY_STYLES: Record<
  ConcreteNewsCategory,
  {
    label: string;
    dotClass: string;
    barClass: string;
    badgeClass: string;
    textClass: string;
  }
> = {
  TV_STREAMING: {
    label: "TV & Streaming",
    dotClass: "bg-sky-400",
    barClass: "from-sky-400 to-cyan-400",
    badgeClass: "border-sky-400/30 bg-sky-400/10 text-sky-300",
    textClass: "text-sky-400",
  },
  HOLLYWOOD: {
    label: "Hollywood",
    dotClass: "bg-yellow-400",
    barClass: "from-yellow-400 to-amber-400",
    badgeClass: "border-yellow-400/30 bg-yellow-400/10 text-yellow-300",
    textClass: "text-yellow-400",
  },
  BOLLYWOOD: {
    label: "Bollywood",
    dotClass: "bg-amber-400",
    barClass: "from-orange-400 to-amber-400",
    badgeClass: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    textClass: "text-amber-400",
  },
  ASIAN: {
    label: "Asian",
    dotClass: "bg-pink-400",
    barClass: "from-pink-400 to-rose-400",
    badgeClass: "border-pink-400/30 bg-pink-400/10 text-pink-300",
    textClass: "text-pink-400",
  },
  WORLDWIDE: {
    label: "World Wide",
    dotClass: "bg-violet-400",
    barClass: "from-violet-400 to-indigo-400",
    badgeClass: "border-violet-400/30 bg-violet-400/10 text-violet-300",
    textClass: "text-violet-400",
  },
  PARTNER_OUTLETS: {
    label: "Partner Outlet",
    dotClass: "bg-emerald-400",
    barClass: "from-emerald-400 to-teal-400",
    badgeClass: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
    textClass: "text-emerald-400",
  },
};

const TOPIC_TAG_STYLES: Record<NewsTopicTag, string> = {
  Trailer: "border-rose-400/35 bg-rose-500/15 text-rose-300",
  "Box Office": "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
  Review: "border-purple-400/35 bg-purple-500/15 text-purple-200",
  Awards: "border-yellow-400/40 bg-yellow-400/15 text-yellow-300",
  Renewal: "border-sky-400/35 bg-sky-500/15 text-sky-300",
  Casting: "border-indigo-400/35 bg-indigo-500/15 text-indigo-300",
  Scoop: "border-amber-400/35 bg-amber-500/15 text-amber-300",
};

const SOURCE_ACCENT_PALETTE: Record<string, string> = {
  Variety: "bg-rose-500/20 text-rose-300 border-rose-400/30",
  "Variety Global": "bg-rose-500/20 text-rose-300 border-rose-400/30",
  Deadline: "bg-amber-500/20 text-amber-300 border-amber-400/30",
  "The Hollywood Reporter": "bg-yellow-500/20 text-yellow-300 border-yellow-400/30",
  TheWrap: "bg-orange-500/20 text-orange-300 border-orange-400/30",
  IndieWire: "bg-indigo-500/20 text-indigo-300 border-indigo-400/30",
  Collider: "bg-sky-500/20 text-sky-300 border-sky-400/30",
  "Screen Rant": "bg-yellow-500/20 text-yellow-300 border-yellow-400/30",
  "/Film": "bg-red-500/20 text-red-300 border-red-400/30",
  JoBlo: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
  TVLine: "bg-violet-500/20 text-violet-300 border-violet-400/30",
  Vulture: "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/30",
  IGN: "bg-red-500/20 text-red-300 border-red-400/30",
  "Bollywood Hungama": "bg-orange-500/20 text-orange-300 border-orange-400/30",
  "The Indian Express": "bg-sky-500/20 text-sky-300 border-sky-400/30",
  "Hindustan Times": "bg-cyan-500/20 text-cyan-300 border-cyan-400/30",
  "Times of India": "bg-red-500/20 text-red-300 border-red-400/30",
  Pinkvilla: "bg-pink-500/20 text-pink-300 border-pink-400/30",
  Koimoi: "bg-amber-500/20 text-amber-300 border-amber-400/30",
  Filmfare: "bg-rose-500/20 text-rose-300 border-rose-400/30",
  Soompi: "bg-pink-500/20 text-pink-300 border-pink-400/30",
  Zapzee: "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/30",
  Dramabeans: "bg-rose-500/20 text-rose-300 border-rose-400/30",
  "Anime News Network": "bg-blue-500/20 text-blue-300 border-blue-400/30",
  MyAnimeList: "bg-indigo-500/20 text-indigo-300 border-indigo-400/30",
  SCMP: "bg-amber-500/20 text-amber-300 border-amber-400/30",
  EasternKicks: "bg-cyan-500/20 text-cyan-300 border-cyan-400/30",
  "Cinema Escapist": "bg-teal-500/20 text-teal-300 border-teal-400/30",
  "The Guardian": "bg-blue-500/20 text-blue-300 border-blue-400/30",
  BBC: "bg-red-500/20 text-red-300 border-red-400/30",
  NME: "bg-rose-500/20 text-rose-300 border-rose-400/30",
  "Digital Spy": "bg-sky-500/20 text-sky-300 border-sky-400/30",
  "Film Stories": "bg-indigo-500/20 text-indigo-300 border-indigo-400/30",
  ScreenHub: "bg-teal-500/20 text-teal-300 border-teal-400/30",
  "MUBI Notebook": "bg-blue-500/20 text-blue-300 border-blue-400/30",
  "The Film Stage": "bg-purple-500/20 text-purple-300 border-purple-400/30",
  "The Cosmic Circus": "bg-emerald-500/20 text-emerald-300 border-emerald-400/35",
  "Film Obsessive": "bg-teal-500/20 text-teal-300 border-teal-400/35",
  "Brent Marchant": "bg-emerald-500/20 text-emerald-300 border-emerald-400/35",
  "Movies With Tarek": "bg-cyan-500/20 text-cyan-300 border-cyan-400/35",
  "Loud and Clear Reviews": "bg-purple-500/20 text-purple-300 border-purple-400/35",
  "Asian Movie Pulse": "bg-pink-500/20 text-pink-300 border-pink-400/35",
};

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return "Just now";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function getSourceInitials(name: string): string {
  const words = name
    .replace(/^the\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "N";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function SourceChip({
  sourceName,
  size = "sm",
}: {
  sourceName: string;
  size?: "xs" | "sm";
}) {
  const tone =
    SOURCE_ACCENT_PALETTE[sourceName] ??
    "bg-white/10 text-zinc-200 border-white/15";
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      <span
        className={`flex shrink-0 items-center justify-center rounded border font-black tracking-tight ${tone} ${
          size === "xs" ? "h-4 w-4 text-[8px]" : "h-5 w-5 text-[9px]"
        }`}
        aria-hidden="true"
      >
        {getSourceInitials(sourceName)}
      </span>
      <span
        className={`font-bold truncate ${
          size === "xs" ? "text-[11px] text-zinc-300" : "text-xs text-zinc-200"
        }`}
      >
        {sourceName}
      </span>
    </span>
  );
}

function TopicTagBadge({ tag }: { tag: NewsTopicTag | null }) {
  if (!tag) return null;
  const cls = TOPIC_TAG_STYLES[tag] ?? "border-white/15 bg-white/10 text-zinc-200";
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider shrink-0 ${cls}`}
    >
      {tag}
    </span>
  );
}

function PersonalTitleBadge({
  titleId,
  watchlistSet,
  trackingSet,
  overlay = false,
}: {
  titleId: string;
  watchlistSet: Set<string>;
  trackingSet: Set<string>;
  overlay?: boolean;
}) {
  const onWatchlist = watchlistSet.has(titleId);
  const isTracking = trackingSet.has(titleId);
  if (!onWatchlist && !isTracking) return null;

  if (onWatchlist) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold shrink-0 ${
          overlay
            ? "border-yellow-400/60 bg-black/75 text-yellow-300 backdrop-blur-md"
            : "border-yellow-400/40 bg-yellow-400/15 text-yellow-300"
        }`}
      >
        <Bookmark className="h-2.5 w-2.5 fill-current" />
        <span>On Your Watchlist</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold shrink-0 ${
        overlay
          ? "border-amber-400/60 bg-black/75 text-amber-200 backdrop-blur-md"
          : "border-amber-400/40 bg-amber-400/15 text-amber-200"
      }`}
    >
      <Bell className="h-2.5 w-2.5 fill-current" />
      <span>Tracking</span>
    </span>
  );
}

function TitleScorePill({
  title,
  compact = false,
}: {
  title: MatchedTitleInfo;
  compact?: boolean;
}) {
  if (title.isUpcoming) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1 shrink-0">
        <span className="inline-flex items-center rounded-full border border-amber-400/45 bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
          {compact ? "Soon" : "Coming Soon"}
        </span>
        {title.criticScore != null && (title.criticReviewCount ?? 0) > 0 && (
          <span
            title={`Approved Critics (${title.criticReviewCount} ${title.criticReviewCount === 1 ? "verdict" : "verdicts"})`}
            className="inline-flex items-center gap-0.5 rounded-full border border-purple-400/35 bg-purple-500/20 px-2 py-0.5 text-[10px] font-extrabold text-purple-200 tabular-nums"
          >
            <Star className="h-2.5 w-2.5 fill-current" />
            <span>{formatScore(title.criticScore)}</span>
            {title.criticReviewCount > 0 && (
              <span className="text-[9px] opacity-80">
                ({title.criticReviewCount})
              </span>
            )}
          </span>
        )}
      </span>
    );
  }

  const showFounder = title.hasFoundersCut;
  const showCritic =
    title.criticScore != null && (title.criticReviewCount ?? 0) > 0;
  const showRoom =
    title.roomScore != null && (title.roomReviewCount ?? 0) > 0;

  if (!showFounder && !showCritic && !showRoom) return null;

  return (
    <span className="inline-flex flex-wrap items-center gap-1 shrink-0">
      {showFounder && (
        <span
          title="The Founder's Cut"
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${title.verdictBgClass}`}
        >
          <span>{formatScore(title.foundersCutScore)}/5</span>
          {!compact && title.verdictLabel && (
            <span className="font-bold opacity-90">· {title.verdictLabel}</span>
          )}
        </span>
      )}
      {showCritic && (
        <span
          title={`Approved Critics (${title.criticReviewCount} ${title.criticReviewCount === 1 ? "verdict" : "verdicts"})`}
          className="inline-flex items-center gap-0.5 rounded-full border border-purple-400/35 bg-purple-500/20 px-2 py-0.5 text-[10px] font-extrabold text-purple-200 tabular-nums"
        >
          <Star className="h-2.5 w-2.5 fill-current" />
          <span>{formatScore(title.criticScore!)}</span>
          {title.criticReviewCount > 0 && (
            <span className="text-[9px] opacity-80">
              ({title.criticReviewCount})
            </span>
          )}
        </span>
      )}
      {showRoom && (
        <span
          title={`The Room (${title.roomReviewCount} ${title.roomReviewCount === 1 ? "review" : "reviews"})`}
          className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
            title.roomVerdictBadgeClass ??
            "border-sky-400/35 bg-sky-500/20 text-sky-300"
          }`}
        >
          <Users className="h-2.5 w-2.5" />
          <span>{formatScore(title.roomScore!)}</span>
          {title.roomReviewCount > 0 && (
            <span className="text-[9px] opacity-80">
              ({title.roomReviewCount})
            </span>
          )}
        </span>
      )}
    </span>
  );
}

/** Crisp 16:9 widescreen frame strictly powered by our own TMDB backdrop/poster */
function TitleVisualFrame({
  title,
  storyCount,
  watchlistSet,
  trackingSet,
  aspectClass = "aspect-[16/9]",
  large = false,
}: {
  title: MatchedTitleInfo;
  storyCount: number;
  watchlistSet: Set<string>;
  trackingSet: Set<string>;
  aspectClass?: string;
  large?: boolean;
}) {
  const imageSrc = title.backdropUrl || title.posterUrl;
  const isPosterFallback = !title.backdropUrl;

  return (
    <Link
      href={`/title/${title.slug}`}
      data-cinema-hero="true"
      className={`group/frame relative block w-full overflow-hidden bg-[#0b0d14] ${aspectClass}`}
    >
      {isPosterFallback ? (
        <>
          <img
            src={imageSrc}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover scale-110 blur-xl opacity-45"
          />
          <img
            src={imageSrc}
            alt={title.title}
            className="relative z-10 mx-auto h-full w-auto object-contain py-2 drop-shadow-2xl transition-transform duration-500 group-hover/frame:scale-105"
          />
        </>
      ) : (
        <img
          src={imageSrc}
          alt={title.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover/frame:scale-105"
        />
      )}

      {/* Rich cinematic vignette */}
      <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/95 via-black/45 to-black/15" />

      {/* Top badges */}
      <div className="absolute top-2.5 left-2.5 right-2.5 sm:top-3 sm:left-3 sm:right-3 z-20 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/65 px-2 sm:px-2.5 py-0.5 sm:py-1 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-yellow-300 backdrop-blur-md">
            <Flame className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-yellow-400" />
            <span>
              {storyCount > 1 ? `${storyCount} Stories` : "In The News"}
            </span>
          </span>
          <PersonalTitleBadge
            titleId={title.id}
            watchlistSet={watchlistSet}
            trackingSet={trackingSet}
            overlay
          />
        </div>

        <TitleScorePill title={title} compact={!large} />
      </div>

      {/* Bottom title overlay */}
      <div className="absolute inset-x-0 bottom-0 z-20 p-3 sm:p-4 flex items-end justify-between gap-2.5 sm:gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold text-zinc-300">
            {title.type === "TV_SERIES" ? (
              <Tv className="h-3 w-3 text-sky-400 shrink-0" />
            ) : (
              <Film className="h-3 w-3 text-yellow-400 shrink-0" />
            )}
            <span>{title.type === "TV_SERIES" ? "TV Series" : "Movie"}</span>
            <span>·</span>
            <span>{title.releaseYear}</span>
            {title.genres.length > 0 && (
              <>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline truncate">
                  {title.genres.slice(0, 2).join(", ")}
                </span>
              </>
            )}
          </div>
          <h3
            className={`font-black text-white tracking-tight truncate mt-0.5 group-hover/frame:text-yellow-300 transition ${
              large ? "text-lg sm:text-2xl" : "text-[15px] sm:text-lg"
            }`}
          >
            {title.title}
          </h3>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 sm:px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-bold text-white backdrop-blur-md group-hover/frame:border-yellow-400/70 group-hover/frame:bg-yellow-400 group-hover/frame:text-black transition shrink-0">
          <span>Verdict</span>
          <ChevronRight className="h-3 w-3" />
        </span>
      </div>
    </Link>
  );
}

export default function NewsFeedClient({
  initialData,
  categories,
  watchlistTitleIds = [],
  trackingTitleIds = [],
}: NewsFeedClientProps) {
  const [activeCategory, setActiveCategory] = useState<NewsCategoryKey>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [items, setItems] = useState<PublicNewsItem[]>(initialData.items);
  const [spotlightClusters, setSpotlightClusters] = useState<
    NewsSpotlightCluster[]
  >(initialData.spotlightClusters);
  const [partnerDispatches, setPartnerDispatches] = useState<PublicNewsItem[]>(
    initialData.partnerDispatches
  );
  const [sectionBriefings, setSectionBriefings] = useState<
    NewsSectionBriefing[]
  >(initialData.sectionBriefings ?? []);
  const [total, setTotal] = useState<number>(initialData.total);
  const [page, setPage] = useState<number>(initialData.page);
  const [hasMore, setHasMore] = useState<boolean>(initialData.hasMore);
  const [categoryCounts, setCategoryCounts] = useState<
    Record<NewsCategoryKey, number>
  >(initialData.categoryCounts);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    initialData.lastSyncedAt
  );
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [todayLabel, setTodayLabel] = useState<string>("");

  const watchlistSet = useMemo(
    () => new Set(watchlistTitleIds),
    [watchlistTitleIds]
  );
  const trackingSet = useMemo(
    () => new Set(trackingTitleIds),
    [trackingTitleIds]
  );

  const isFirstRender = useRef(true);

  // Apple News–style local daily masthead date (hydrated client-side to match user's timezone)
  useEffect(() => {
    setTodayLabel(
      new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
      }).format(new Date())
    );
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    let cancelled = false;
    async function loadFiltered() {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          category: activeCategory,
          page: "1",
          limit: "28",
        });
        if (debouncedQuery) params.set("q", debouncedQuery);

        const res = await fetch(`/api/news?${params.toString()}`);
        if (!res.ok || cancelled) return;
        const data: PaginatedNewsResult = await res.json();
        if (cancelled) return;

        setItems(data.items);
        setSpotlightClusters(data.spotlightClusters ?? []);
        setPartnerDispatches(data.partnerDispatches ?? []);
        setSectionBriefings(data.sectionBriefings ?? []);
        setTotal(data.total);
        setPage(data.page);
        setHasMore(data.hasMore);
        setCategoryCounts(data.categoryCounts);
        setLastSyncedAt(data.lastSyncedAt);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadFiltered();
    return () => {
      cancelled = true;
    };
  }, [activeCategory, debouncedQuery]);

  async function handleLoadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const params = new URLSearchParams({
        category: activeCategory,
        page: String(nextPage),
        limit: "28",
      });
      if (debouncedQuery) params.set("q", debouncedQuery);

      const res = await fetch(`/api/news?${params.toString()}`);
      if (!res.ok) return;
      const data: PaginatedNewsResult = await res.json();
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const merged = [...prev];
        for (const item of data.items) {
          if (!seen.has(item.id)) merged.push(item);
        }
        return merged;
      });
      setPage(data.page);
      setHasMore(data.hasMore);
      setTotal(data.total);
    } finally {
      setLoadingMore(false);
    }
  }

  function jumpToCategory(cat: NewsCategoryKey) {
    setActiveCategory(cat);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const showSpotlight = !debouncedQuery && spotlightClusters.length > 0;
  const leadCluster = showSpotlight ? spotlightClusters[0] : null;
  const secondaryClusters = showSpotlight ? spotlightClusters.slice(1, 5) : [];

  const personalMatchesCount = useMemo(() => {
    if (watchlistSet.size === 0 && trackingSet.size === 0) return 0;
    const matchedIds = new Set<string>();
    for (const c of spotlightClusters) {
      if (watchlistSet.has(c.title.id) || trackingSet.has(c.title.id)) {
        matchedIds.add(c.title.id);
      }
    }
    for (const item of items) {
      if (
        item.matchedTitle &&
        (watchlistSet.has(item.matchedTitle.id) ||
          trackingSet.has(item.matchedTitle.id))
      ) {
        matchedIds.add(item.matchedTitle.id);
      }
    }
    return matchedIds.size;
  }, [spotlightClusters, items, watchlistSet, trackingSet]);

  // Deduplicate stories already showcased in Spotlight Clusters
  const showcasedIds = useMemo(() => {
    const ids = new Set<string>();
    if (!showSpotlight) return ids;
    for (const c of spotlightClusters.slice(0, 5)) {
      ids.add(c.leadStory.id);
      for (const rel of c.relatedStories) ids.add(rel.id);
    }
    return ids;
  }, [showSpotlight, spotlightClusters]);

  const wireItems = useMemo(
    () => items.filter((item) => !showcasedIds.has(item.id)),
    [items, showcasedIds]
  );

  const showPartnerStrip =
    !debouncedQuery &&
    activeCategory === "ALL" &&
    partnerDispatches.length > 0;

  const showSectionBriefings =
    !debouncedQuery &&
    activeCategory === "ALL" &&
    sectionBriefings.length > 0;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-18 sm:pt-24 md:pt-28 pb-16 space-y-5 sm:space-y-6">
      {/* Apple News–Inspired Daily Masthead + 7 Unclipped Category Pills */}
      <header className="space-y-3.5 sm:space-y-4 border-b border-white/10 pb-4 sm:pb-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl border border-yellow-400/35 bg-yellow-400/15 text-yellow-300 shadow-md shadow-yellow-400/10">
              <Newspaper className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  Cinema &amp; TV News
                </h1>
                {todayLabel && (
                  <span className="text-sm sm:text-base font-bold text-zinc-400">
                    {todayLabel}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300 self-center">
                  100% Ad-Free
                </span>
              </div>
              <p className="text-xs text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                <span>Direct links to original publishers</span>
                {lastSyncedAt && (
                  <>
                    <span className="text-zinc-600">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-sky-400" />
                      Updated {formatRelativeTime(lastSyncedAt)}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Search box tucked cleanly in header so pills never clip */}
          <div className="relative w-full md:w-72 lg:w-80 shrink-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search movies, shows, outlets..."
              className="w-full rounded-full border border-white/12 bg-[#10131d] pl-10 pr-9 py-2 text-xs sm:text-sm text-white placeholder-zinc-500 focus:border-yellow-400/60 focus:outline-none transition"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear news filter"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Full-Width 7-Tab Category Strip */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {categories.map((cat) => {
            const active = activeCategory === cat.key;
            const count = categoryCounts[cat.key] ?? 0;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveCategory(cat.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs sm:text-[13px] font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  active
                    ? "border-yellow-400 bg-yellow-400 text-black shadow-md shadow-yellow-400/20"
                    : "border-white/10 bg-[#10131d] text-zinc-300 hover:border-yellow-400/40 hover:text-white"
                }`}
              >
                <span>{cat.label}</span>
                {count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                      active
                        ? "bg-black/15 text-black"
                        : "bg-white/10 text-zinc-400"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {loading ? (
        <div className="space-y-6 animate-pulse">
          <div className="h-72 rounded-2xl border border-white/10 bg-[#10131d]" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-64 rounded-2xl border border-white/10 bg-[#10131d]" />
            <div className="h-64 rounded-2xl border border-white/10 bg-[#10131d]" />
          </div>
        </div>
      ) : (
        <>
          {/* TIER 1: IN THE SPOTLIGHT — Google News–Style Visual Movie/TV Story Clusters */}
          {leadCluster && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-5 w-1 rounded-full bg-yellow-400" />
                  <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                    In The Spotlight
                  </h2>
                  <span className="hidden sm:inline text-xs text-zinc-400">
                    Titles making headlines right now
                  </span>
                </div>

                {personalMatchesCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-400/35 bg-yellow-400/10 px-3 py-1 text-[11px] font-bold text-yellow-300">
                    <Bookmark className="h-3 w-3 fill-current" />
                    <span>
                      {personalMatchesCount}{" "}
                      {personalMatchesCount === 1 ? "title" : "titles"} from
                      your list in today&apos;s news
                    </span>
                  </span>
                )}
              </div>

              {/* Lead Full-Width Cluster Card */}
              <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-white/12 bg-[#10131d] overflow-hidden shadow-xl shadow-black/30">
                <div className="lg:col-span-6">
                  <TitleVisualFrame
                    title={leadCluster.title}
                    storyCount={leadCluster.totalStories}
                    watchlistSet={watchlistSet}
                    trackingSet={trackingSet}
                    aspectClass="h-44 sm:h-56 lg:h-full lg:min-h-[300px]"
                    large
                  />
                </div>

                <div className="lg:col-span-6 p-4 sm:p-6 flex flex-col justify-between gap-3.5 sm:gap-4">
                  {/* Lead Story */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <SourceChip sourceName={leadCluster.leadStory.sourceName} />
                        <TopicTagBadge tag={leadCluster.leadStory.topicTag} />
                      </div>
                      <time
                        dateTime={leadCluster.leadStory.publishedAt}
                        className="text-[11px] text-zinc-400 whitespace-nowrap"
                      >
                        {formatRelativeTime(leadCluster.leadStory.publishedAt)}
                      </time>
                    </div>

                    <h3 className="text-lg sm:text-xl font-extrabold leading-snug text-white">
                      <a
                        href={leadCluster.leadStory.outboundUrl}
                        target="_blank"
                        rel="noopener"
                        className="hover:text-yellow-300 transition-colors"
                      >
                        {leadCluster.leadStory.headline}
                      </a>
                    </h3>

                    {leadCluster.leadStory.teaser && (
                      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed line-clamp-2">
                        {leadCluster.leadStory.teaser}
                      </p>
                    )}

                    <a
                      href={leadCluster.leadStory.outboundUrl}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex items-center gap-1 text-xs font-bold text-yellow-300 hover:underline"
                    >
                      <span>
                        Read full story on {leadCluster.leadStory.sourceName}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  {/* Stacked Multi-Outlet Related Headlines */}
                  {leadCluster.relatedStories.length > 0 ? (
                    <div className="border-t border-white/10 pt-3.5 space-y-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                        More Coverage on {leadCluster.title.title}
                      </p>
                      <div className="space-y-2.5">
                        {leadCluster.relatedStories.map((story) => (
                          <a
                            key={story.id}
                            href={story.outboundUrl}
                            target="_blank"
                            rel="noopener"
                            className="group/rel block rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 hover:border-yellow-400/40 hover:bg-white/[0.04] transition"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <SourceChip
                                  sourceName={story.sourceName}
                                  size="xs"
                                />
                                <TopicTagBadge tag={story.topicTag} />
                              </div>
                              <span className="text-[10px] text-zinc-500 whitespace-nowrap">
                                {formatRelativeTime(story.publishedAt)}
                              </span>
                            </div>
                            <p className="text-xs sm:text-[13px] font-bold text-zinc-200 group-hover/rel:text-yellow-300 leading-snug line-clamp-2 transition-colors">
                              {story.headline}
                            </p>
                          </a>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="border-t border-white/10 pt-3.5 flex items-center justify-between gap-3">
                      <p className="text-xs text-zinc-400">
                        See scores, Approved Critics verdicts &amp; trailer on
                        theCineMontage
                      </p>
                      <Link
                        href={`/title/${leadCluster.title.slug}`}
                        className="inline-flex items-center gap-1 rounded-full bg-yellow-400 px-3.5 py-1.5 text-xs font-extrabold text-black hover:bg-yellow-300 transition shrink-0"
                      >
                        <span>Open Title</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              {/* Secondary Visual Story Clusters (Horizontal Snap Carousel on Mobile, 2-Column Grid on md+) */}
              {secondaryClusters.length > 0 && (
                <div className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar gap-3 -mx-4 px-4 pb-1 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 md:gap-4">
                  {secondaryClusters.map((cluster) => (
                    <article
                      key={cluster.title.id}
                      className="w-[82vw] max-w-[320px] shrink-0 snap-start md:w-auto md:max-w-none flex flex-col rounded-2xl border border-white/10 bg-[#10131d] overflow-hidden hover:border-yellow-400/35 transition shadow-sm"
                    >
                      <TitleVisualFrame
                        title={cluster.title}
                        storyCount={cluster.totalStories}
                        watchlistSet={watchlistSet}
                        trackingSet={trackingSet}
                        aspectClass="h-36 sm:h-44 md:h-auto md:aspect-[16/9]"
                      />

                      <div className="p-3.5 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <SourceChip
                                sourceName={cluster.leadStory.sourceName}
                                size="xs"
                              />
                              <TopicTagBadge tag={cluster.leadStory.topicTag} />
                            </div>
                            <time
                              dateTime={cluster.leadStory.publishedAt}
                              className="text-[11px] text-zinc-400"
                            >
                              {formatRelativeTime(cluster.leadStory.publishedAt)}
                            </time>
                          </div>
                          <h3 className="text-[15px] font-extrabold leading-snug text-white">
                            <a
                              href={cluster.leadStory.outboundUrl}
                              target="_blank"
                              rel="noopener"
                              className="hover:text-yellow-300 transition-colors line-clamp-2"
                            >
                              {cluster.leadStory.headline}
                            </a>
                          </h3>
                          {cluster.leadStory.teaser &&
                            cluster.relatedStories.length === 0 && (
                              <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                                {cluster.leadStory.teaser}
                              </p>
                            )}
                        </div>

                        {cluster.relatedStories.length > 0 && (
                          <div className="border-t border-white/[0.08] pt-2.5 space-y-2">
                            {cluster.relatedStories.slice(0, 2).map((rel) => (
                              <a
                                key={rel.id}
                                href={rel.outboundUrl}
                                target="_blank"
                                rel="noopener"
                                className="group/item flex items-start justify-between gap-2 text-xs hover:text-yellow-300 transition"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] font-bold text-zinc-400">
                                      {rel.sourceName} ·{" "}
                                      {formatRelativeTime(rel.publishedAt)}
                                    </span>
                                    <TopicTagBadge tag={rel.topicTag} />
                                  </div>
                                  <p className="font-semibold text-zinc-200 group-hover/item:text-yellow-300 line-clamp-1">
                                    {rel.headline}
                                  </p>
                                </div>
                                <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 group-hover/item:text-yellow-300 shrink-0 mt-1" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TIER 2: FOUNDING CRITIC DISPATCHES (Dynamically Gated to Approved Critics Only) */}
          {showPartnerStrip && (
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-5 w-1 rounded-full bg-emerald-400" />
                  <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                    From Our Approved Critics
                  </h2>
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    <Sparkles className="h-2.5 w-2.5" />
                    Partner Outlets
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToCategory("PARTNER_OUTLETS")}
                  className="inline-flex items-center gap-1 text-xs font-bold text-yellow-300 hover:underline cursor-pointer shrink-0"
                >
                  <span>View all</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex gap-3 sm:gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-4 pb-2 sm:mx-0 sm:px-0">
                {partnerDispatches.map((story) => {
                  const mt = story.matchedTitle;
                  return (
                    <article
                      key={story.id}
                      className="w-[250px] sm:w-[300px] shrink-0 snap-start flex flex-col justify-between rounded-2xl border border-white/10 bg-[#10131d] overflow-hidden hover:border-emerald-400/45 transition"
                    >
                      {mt && (mt.backdropUrl || mt.posterUrl) ? (
                        <Link
                          href={`/title/${mt.slug}`}
                          data-cinema-hero="true"
                          className="relative block h-32 sm:h-36 w-full overflow-hidden bg-[#0b0d14]"
                        >
                          <img
                            src={mt.backdropUrl || mt.posterUrl}
                            alt={mt.title}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                          <div className="absolute top-2 left-2.5">
                            <PersonalTitleBadge
                              titleId={mt.id}
                              watchlistSet={watchlistSet}
                              trackingSet={trackingSet}
                              overlay
                            />
                          </div>
                          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-white truncate">
                              {mt.title}
                            </span>
                            <TitleScorePill title={mt} compact />
                          </div>
                        </Link>
                      ) : (
                        <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400/70 via-purple-400/60 to-yellow-400/60" />
                      )}

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <SourceChip
                                sourceName={story.sourceName}
                                size="xs"
                              />
                              <TopicTagBadge tag={story.topicTag} />
                            </div>
                            <time
                              dateTime={story.publishedAt}
                              className="text-[10px] text-zinc-400 whitespace-nowrap"
                            >
                              {formatRelativeTime(story.publishedAt)}
                            </time>
                          </div>
                          <h3 className="text-sm font-extrabold text-white leading-snug line-clamp-3">
                            <a
                              href={story.outboundUrl}
                              target="_blank"
                              rel="noopener"
                              className="hover:text-yellow-300 transition-colors"
                            >
                              {story.headline}
                            </a>
                          </h3>
                        </div>

                        <a
                          href={story.outboundUrl}
                          target="_blank"
                          rel="noopener"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 hover:underline pt-1"
                        >
                          <span>Read on {story.sourceName}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* TIER 2.5: APPLE NEWS–STYLE SECTION BRIEFINGS (Top Stories Front Page Only) */}
          {showSectionBriefings && (
            <section className="space-y-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="h-5 w-1 rounded-full bg-purple-400" />
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  Section Briefings
                </h2>
                <span className="hidden sm:inline text-xs text-zinc-400">
                  Quick front-page digest across every cinema beat
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sectionBriefings.map((briefing) => {
                  const style =
                    CATEGORY_STYLES[briefing.category] ??
                    CATEGORY_STYLES.HOLLYWOOD;
                  return (
                    <div
                      key={briefing.category}
                      className="flex flex-col rounded-2xl border border-white/10 bg-[#10131d] overflow-hidden"
                    >
                      <div
                        className={`h-1 w-full bg-gradient-to-r ${style.barClass}`}
                      />
                      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-white/[0.07]">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${style.dotClass}`}
                          />
                          <h3 className="text-sm font-black text-white">
                            {briefing.label}
                          </h3>
                          <span className="text-[11px] font-semibold text-zinc-500 tabular-nums">
                            {briefing.totalCount}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => jumpToCategory(briefing.category)}
                          className="inline-flex items-center gap-0.5 text-[11px] font-bold text-yellow-300 hover:underline cursor-pointer"
                        >
                          <span>See all</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="divide-y divide-white/[0.06] flex-1">
                        {briefing.stories.map((story) => (
                          <a
                            key={story.id}
                            href={story.outboundUrl}
                            target="_blank"
                            rel="noopener"
                            className="group/brief block px-4 py-3 hover:bg-white/[0.025] transition space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[10px] font-bold text-zinc-400 truncate">
                                  {story.sourceName}
                                </span>
                                <TopicTagBadge tag={story.topicTag} />
                              </div>
                              <span className="text-[10px] text-zinc-500 whitespace-nowrap">
                                {formatRelativeTime(story.publishedAt)}
                              </span>
                            </div>
                            <p className="text-[13px] font-bold text-zinc-100 group-hover/brief:text-yellow-300 leading-snug line-clamp-2 transition-colors">
                              {story.headline}
                            </p>
                          </a>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* TIER 3: LATEST INDUSTRY WIRE (Clean, Tight Magazine List) */}
          <section className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-5 w-1 rounded-full bg-sky-400" />
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  {debouncedQuery
                    ? `Results for "${debouncedQuery}"`
                    : "Latest Industry Wire"}
                </h2>
              </div>
              <span className="text-xs text-zinc-400 tabular-nums">
                {total.toLocaleString()} {total === 1 ? "story" : "stories"}
              </span>
            </div>

            {wireItems.length === 0 && !leadCluster ? (
              <div className="rounded-2xl border border-white/10 bg-[#10131d] px-6 py-14 text-center space-y-2.5">
                <Newspaper className="mx-auto h-8 w-8 text-zinc-500" />
                <p className="text-base font-bold text-white">
                  No stories matched
                </p>
                <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
                  {debouncedQuery
                    ? `No recent headlines matched "${debouncedQuery}". Try another movie, show, or outlet name.`
                    : "Fresh headlines are syncing from official RSS feeds. Check back in a moment."}
                </p>
                {debouncedQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-yellow-400/40 bg-yellow-400/10 px-4 py-1.5 text-xs font-bold text-yellow-300 hover:bg-yellow-400/20 transition cursor-pointer"
                  >
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-[#10131d] overflow-hidden">
                <div className="grid grid-cols-1 lg:grid-cols-2 divide-y divide-white/[0.07] lg:divide-y-0">
                  {wireItems.map((item, idx) => {
                    const catStyle =
                      CATEGORY_STYLES[item.category] ??
                      CATEGORY_STYLES.HOLLYWOOD;
                    const mt = item.matchedTitle;
                    const isRightCol = idx % 2 === 1;

                    return (
                      <article
                        key={item.id}
                        className={`group flex items-start justify-between gap-3.5 p-4 sm:px-5 sm:py-4 hover:bg-white/[0.025] transition border-b border-white/[0.07] ${
                          isRightCol ? "lg:border-l lg:border-l-white/[0.07]" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <SourceChip sourceName={item.sourceName} size="xs" />
                            <TopicTagBadge tag={item.topicTag} />
                            <span className="text-zinc-600 text-[10px]">·</span>
                            <time
                              dateTime={item.publishedAt}
                              className="text-[11px] text-zinc-400 whitespace-nowrap"
                            >
                              {formatRelativeTime(item.publishedAt)}
                            </time>
                            {activeCategory === "ALL" && (
                              <>
                                <span className="text-zinc-600 text-[10px]">
                                  ·
                                </span>
                                <span
                                  className={`text-[10px] font-bold ${catStyle.textClass}`}
                                >
                                  {catStyle.label}
                                </span>
                              </>
                            )}
                          </div>

                          <h3 className="text-[14px] sm:text-[15px] font-bold leading-snug text-white">
                            <a
                              href={item.outboundUrl}
                              target="_blank"
                              rel="noopener"
                              className="hover:text-yellow-300 transition-colors line-clamp-2"
                            >
                              {item.headline}
                            </a>
                          </h3>

                          {item.teaser && (
                            <p className="text-xs text-zinc-400 leading-relaxed line-clamp-1">
                              {item.teaser}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                            <a
                              href={item.outboundUrl}
                              target="_blank"
                              rel="noopener"
                              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-zinc-400 hover:text-yellow-300 transition"
                            >
                              <span>{item.sourceHost}</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </a>

                            {mt && (
                              <>
                                <Link
                                  href={`/title/${mt.slug}`}
                                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-yellow-300 hover:underline"
                                >
                                  <span className="truncate max-w-[160px]">
                                    {mt.title}
                                  </span>
                                  <TitleScorePill title={mt} compact />
                                </Link>
                                <PersonalTitleBadge
                                  titleId={mt.id}
                                  watchlistSet={watchlistSet}
                                  trackingSet={trackingSet}
                                />
                              </>
                            )}
                          </div>
                        </div>

                        {/* ONLY render our own TMDB poster if matched — zero scraped publisher images */}
                        {mt && mt.posterUrl && (
                          <Link
                            href={`/title/${mt.slug}`}
                            title={`View ${mt.title} on theCineMontage`}
                            className="shrink-0 mt-0.5"
                          >
                            <img
                              src={mt.posterUrl}
                              alt={mt.title}
                              loading="lazy"
                              className="h-16 w-11 rounded-md object-cover border border-white/15 hover:border-yellow-400/70 transition"
                            />
                          </Link>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Load More */}
            {hasMore && (
              <div className="flex justify-center pt-3">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#10131d] px-6 py-2.5 text-xs sm:text-sm font-bold text-white hover:border-yellow-400/60 hover:text-yellow-300 disabled:opacity-50 transition cursor-pointer"
                >
                  {loadingMore ? "Loading more stories..." : "Load More Stories"}
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {/* Transparent Publisher Attribution & Opt-Out Notice */}
      <footer className="rounded-2xl border border-white/10 bg-white/[0.02] px-5 py-4 text-xs text-zinc-400 leading-relaxed flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p>
          <strong className="text-zinc-200">
            Publisher Attribution &amp; Copyright:
          </strong>{" "}
          Headlines and brief single-sentence RSS excerpts remain the property
          of their respective publishers. theCineMontage is 100% ad-free, never
          republishes full articles or publisher photography, uses TMDB catalog
          artwork only for matched titles, and links directly to each original
          publisher.
        </p>
        <a
          href="mailto:parth.sarvan@icloud.com?subject=theCineMontage%20News%20Feed%20Request"
          className="shrink-0 font-bold text-yellow-300 hover:underline whitespace-nowrap"
        >
          Publisher opt-in / opt-out →
        </a>
      </footer>
    </div>
  );
}
