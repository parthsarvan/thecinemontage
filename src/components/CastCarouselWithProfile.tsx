"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  X,
  MapPin,
  Calendar,
  Film,
  Loader2,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import type { CastDetailDTO, PublicTitleDTO } from "@/lib/serializers";
import { formatScore } from "@/lib/scoring";

interface ActorProfileResponse {
  person: {
    tmdbPersonId: number;
    name: string;
    birthday: string | null;
    deathday: string | null;
    age: number | null;
    isDeceased: boolean;
    ageAtRelease: number | null;
    placeOfBirth: string | null;
    biography: string | null;
    profileUrl: string | null;
  } | null;
  titles: PublicTitleDTO[];
}

function formatBirthdayDisplay(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

interface CastCarouselWithProfileProps {
  castDetails: CastDetailDTO[];
  titleSlug: string;
  titleName: string;
  releaseDate: string | null;
  releaseYear: number;
}

export function CastCarouselWithProfile({
  castDetails,
  titleSlug,
  titleName,
  releaseDate,
  releaseYear,
}: CastCarouselWithProfileProps) {
  // Lightweight hover cache: key -> { age, ageAtRelease, isDeceased }
  const [hoverInfo, setHoverInfo] = useState<
    Record<
      string,
      {
        loading?: boolean;
        age: number | null;
        ageAtRelease: number | null;
        isDeceased: boolean;
      }
    >
  >({});
  const inFlightRef = useRef<Set<string>>(new Set());

  // Clicked Actor Modal state
  const [selectedActor, setSelectedActor] = useState<CastDetailDTO | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalData, setModalData] = useState<ActorProfileResponse | null>(null);
  const [bioExpanded, setBioExpanded] = useState(false);

  const actorKey = (actor: CastDetailDTO) =>
    actor.tmdbPersonId ? `id:${actor.tmdbPersonId}` : `name:${actor.name.toLowerCase()}`;

  const fetchActorHoverInfo = async (actor: CastDetailDTO) => {
    const key = actorKey(actor);
    if (hoverInfo[key] || inFlightRef.current.has(key)) return;
    inFlightRef.current.add(key);

    setHoverInfo((prev) => ({
      ...prev,
      [key]: { loading: true, age: null, ageAtRelease: null, isDeceased: false },
    }));

    try {
      const qs = new URLSearchParams();
      if (actor.tmdbPersonId) qs.set("personId", String(actor.tmdbPersonId));
      qs.set("name", actor.name);
      if (releaseDate) qs.set("releaseDate", releaseDate);
      qs.set("releaseYear", String(releaseYear));

      const res = await fetch(`/api/cast?${qs.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as ActorProfileResponse;
      setHoverInfo((prev) => ({
        ...prev,
        [key]: {
          loading: false,
          age: data.person?.age ?? null,
          ageAtRelease: data.person?.ageAtRelease ?? null,
          isDeceased: Boolean(data.person?.isDeceased),
        },
      }));
    } catch {
      setHoverInfo((prev) => ({
        ...prev,
        [key]: { loading: false, age: null, ageAtRelease: null, isDeceased: false },
      }));
    } finally {
      inFlightRef.current.delete(key);
    }
  };

  const openActorModal = async (actor: CastDetailDTO) => {
    setSelectedActor(actor);
    setModalLoading(true);
    setModalData(null);
    setBioExpanded(false);

    try {
      const qs = new URLSearchParams();
      if (actor.tmdbPersonId) qs.set("personId", String(actor.tmdbPersonId));
      qs.set("name", actor.name);
      if (releaseDate) qs.set("releaseDate", releaseDate);
      qs.set("releaseYear", String(releaseYear));
      qs.set("excludeSlug", titleSlug);
      qs.set("filmography", "1");

      const res = await fetch(`/api/cast?${qs.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as ActorProfileResponse;
        setModalData(data);
        const key = actorKey(actor);
        setHoverInfo((prev) => ({
          ...prev,
          [key]: {
            loading: false,
            age: data.person?.age ?? null,
            ageAtRelease: data.person?.ageAtRelease ?? null,
            isDeceased: Boolean(data.person?.isDeceased),
          },
        }));
      }
    } finally {
      setModalLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedActor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedActor(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedActor]);

  return (
    <>
      <div className="min-w-0 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-black tracking-tight text-white">
              Top Billed Cast
            </h2>
            <p className="text-[11px] text-zinc-400">
              Hover for age · Click any actor for bio &amp; other CineMontage titles
            </p>
          </div>
          {castDetails.length > 0 && (
            <span className="text-xs text-zinc-400 shrink-0">
              {castDetails.length} cast members
            </span>
          )}
        </div>

        {castDetails.length > 0 ? (
          <div className="no-scrollbar flex gap-3.5 overflow-x-auto snap-x snap-mandatory pb-2">
            {castDetails.map((actor, idx) => {
              const key = actorKey(actor);
              const info = hoverInfo[key];
              const showAtRelease =
                info &&
                info.age !== null &&
                info.ageAtRelease !== null &&
                Math.abs(info.age - info.ageAtRelease) >= 2;

              return (
                <button
                  key={`${actor.name}-${idx}`}
                  type="button"
                  onMouseEnter={() => fetchActorHoverInfo(actor)}
                  onFocus={() => fetchActorHoverInfo(actor)}
                  onClick={() => openActorModal(actor)}
                  className="group relative w-[132px] sm:w-[144px] shrink-0 snap-start overflow-hidden rounded-2xl border border-white/10 bg-[#10131d] hover:border-yellow-400/50 transition text-left shadow-md cursor-pointer"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#171b29] flex items-center justify-center">
                    {actor.profileUrl ? (
                      <img
                        src={actor.profileUrl}
                        alt={actor.name}
                        className="h-full w-full object-cover object-top group-hover:scale-105 transition duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/5 border border-white/10 text-base font-black text-zinc-400 uppercase">
                        {actor.name
                          .split(" ")
                          .map((w) => w[0])
                          .join("")
                          .slice(0, 2)}
                      </div>
                    )}

                    {/* Hover Age Overlay Badge (keep dark glass over portrait photo) */}
                    <div
                      data-keep-dark="true"
                      data-overlay="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-2.5 pt-6 pb-2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition duration-200"
                    >
                      {info?.loading ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-200">
                          <Loader2 className="h-2.5 w-2.5 animate-spin text-yellow-400" />
                          Loading age…
                        </span>
                      ) : info && info.age !== null ? (
                        <div className="space-y-0.5 leading-tight">
                          <p className="text-[11px] font-extrabold text-yellow-300">
                            {info.isDeceased
                              ? `Lived to ${info.age}`
                              : `Age ${info.age}`}
                          </p>
                          {showAtRelease && (
                            <p className="text-[10px] font-semibold text-zinc-200">
                              Age {info.ageAtRelease} at release
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-[10px] font-bold text-yellow-300">
                          View filmography →
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="p-3 space-y-0.5">
                    <p className="text-xs font-extrabold text-white group-hover:text-yellow-300 transition line-clamp-2 leading-snug">
                      {actor.name}
                    </p>
                    {actor.character && (
                      <p className="text-[11px] text-zinc-400 line-clamp-2 leading-snug">
                        {actor.character}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-zinc-500">No cast details listed yet.</p>
        )}
      </div>

      {/* Actor Mini-Profile & CineMontage Filmography Modal */}
      {selectedActor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setSelectedActor(null)}
        >
          <div
            className="w-full max-w-xl max-h-[86vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0e1017] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#171b29] flex items-center justify-center">
                  {selectedActor.profileUrl || modalData?.person?.profileUrl ? (
                    <img
                      src={
                        selectedActor.profileUrl ||
                        modalData?.person?.profileUrl ||
                        ""
                      }
                      alt={selectedActor.name}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <span className="text-sm font-black text-zinc-400">
                      {selectedActor.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <h3 className="text-lg sm:text-xl font-black text-white leading-tight">
                    {selectedActor.name}
                  </h3>
                  {selectedActor.character && (
                    <p className="text-xs font-semibold text-yellow-300">
                      as {selectedActor.character} in {titleName}
                    </p>
                  )}
                  {modalData?.person && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs text-zinc-400">
                      {modalData.person.age !== null && (
                        <span className="inline-flex items-center gap-1 font-bold text-white">
                          <Calendar className="h-3.5 w-3.5 text-yellow-400" />
                          {modalData.person.isDeceased
                            ? `Lived to ${modalData.person.age}`
                            : `Age ${modalData.person.age}`}
                          {modalData.person.ageAtRelease !== null &&
                            Math.abs(
                              modalData.person.age - modalData.person.ageAtRelease
                            ) >= 2 && (
                              <span className="font-normal text-zinc-400">
                                ({modalData.person.ageAtRelease} at release)
                              </span>
                            )}
                        </span>
                      )}
                      {modalData.person.birthday && (
                        <span>
                          Born {formatBirthdayDisplay(modalData.person.birthday)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedActor(null)}
                className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-400 hover:text-white transition cursor-pointer"
                aria-label="Close actor profile"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {modalLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-400">
                  <Loader2 className="h-5 w-5 animate-spin text-yellow-400" />
                  Loading actor profile…
                </div>
              ) : (
                <>
                  {modalData?.person?.placeOfBirth && (
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300">
                      <MapPin className="h-3.5 w-3.5 text-yellow-400 shrink-0" />
                      {modalData.person.placeOfBirth}
                    </div>
                  )}

                  {modalData?.person?.biography && (() => {
                    const bio = modalData.person.biography.trim();
                    const paragraphs = bio
                      .split(/\n+/)
                      .map((p) => p.trim())
                      .filter(Boolean);
                    const isLong = bio.length > 360 || paragraphs.length > 1;
                    return (
                      <div className="space-y-2">
                        {bioExpanded || !isLong ? (
                          <div className="space-y-2.5 text-xs sm:text-sm leading-relaxed text-zinc-300">
                            {paragraphs.map((para, idx) => (
                              <p key={idx}>{para}</p>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs sm:text-sm leading-relaxed text-zinc-300 line-clamp-5">
                            {paragraphs.join(" ")}
                          </p>
                        )}
                        {isLong && (
                          <button
                            type="button"
                            onClick={() => setBioExpanded((prev) => !prev)}
                            className="inline-flex items-center gap-1 text-xs font-extrabold text-yellow-400 hover:text-yellow-300 transition cursor-pointer"
                          >
                            {bioExpanded ? "Show less ↑" : "Read more ↓"}
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {/* Also on theCineMontage */}
                  <div className="space-y-3 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-yellow-400">
                        <Sparkles className="h-3.5 w-3.5" />
                        Also on theCineMontage ({modalData?.titles.length ?? 0})
                      </h4>
                    </div>

                    {modalData && modalData.titles.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {modalData.titles.map((t) => (
                          <Link
                            key={t.id}
                            href={`/title/${t.slug}`}
                            onClick={() => setSelectedActor(null)}
                            className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#121624] p-2.5 hover:border-yellow-400/50 transition"
                          >
                            <img
                              src={t.posterUrl}
                              alt={t.title}
                              className="h-14 w-10 rounded-lg object-cover shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-xs font-extrabold text-white truncate">
                                {t.title}
                              </p>
                              <p className="text-[11px] text-zinc-400">
                                {t.type === "TV_SERIES" ? "TV Series" : "Movie"} ·{" "}
                                {t.releaseYear}
                              </p>
                              {t.isUpcoming ? (
                                <span className="inline-block rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                  Coming Soon
                                </span>
                              ) : t.hasFoundersCut !== false ? (
                                <span
                                  className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${t.foundersCutVerdict.scoreBgClass}`}
                                >
                                  {formatScore(t.foundersCutScore)}/5 ·{" "}
                                  {t.foundersCutVerdict.shortTag}
                                </span>
                              ) : (
                                <span className="inline-block rounded-md bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-bold text-purple-200">
                                  Critics Only
                                </span>
                              )}
                            </div>
                            <ExternalLink className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-xs text-zinc-400">
                        <Film className="h-4 w-4 text-zinc-500 shrink-0" />
                        No other titles featuring {selectedActor.name} in the
                        catalog yet.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
