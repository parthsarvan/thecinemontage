"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, Share2, X, Loader2, Sparkles, Check, Eye, EyeOff } from "lucide-react";
import {
  formatScore,
  getVerdict,
  isCatalogClassicMovie,
  type MediaType,
  type VerdictTier,
} from "@/lib/scoring";

export interface VerdictCardData {
  title: string;
  slug: string;
  releaseYear: number;
  language: string;
  mediaType: MediaType;
  posterUrl: string;
  score: number;
  reviewerLabel: string; // e.g. "THE FOUNDER'S CUT", "★ APPROVED CRITIC • OUTLET", or "RAJ SARVAN • THE ROOM"
  isCriticCard?: boolean;
  criticPublication?: string | null;
  externalReviewUrl?: string | null;
  quote?: string | null;
  /** Optional extra pillars shown in a sleek strip when rated */
  criticScore?: number | null;
  criticCount?: number;
  roomScore?: number | null;
  roomCount?: number;
}

type CardAspect = "story" | "square";

function tierPalette(tier: VerdictTier) {
  switch (tier) {
    case "premium":
      return {
        bg: "#065F46",
        fg: "#FFFFFF",
        accent: "#34D399",
        glow: "rgba(16, 185, 129, 0.35)",
      };
    case "theater":
      return {
        bg: "#A3E635",
        fg: "#0A0C10",
        accent: "#BEF264",
        glow: "rgba(163, 230, 53, 0.32)",
      };
    case "flex":
      return {
        bg: "#FACC15",
        fg: "#0A0C10",
        accent: "#FDE047",
        glow: "rgba(250, 204, 21, 0.32)",
      };
    case "home":
      return {
        bg: "#FB923C",
        fg: "#0A0C10",
        accent: "#FDBA74",
        glow: "rgba(251, 146, 60, 0.32)",
      };
    case "skip":
      return {
        bg: "#B91C1C",
        fg: "#FFFFFF",
        accent: "#FCA5A5",
        glow: "rgba(220, 38, 38, 0.35)",
      };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:!?]*$/, "")}…`;
  }
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function resolveCanvasImageUrl(url: string): string {
  if (url.startsWith("https://image.tmdb.org/")) {
    return `/api/image-proxy?url=${encodeURIComponent(url)}`;
  }
  return url;
}

function extractShortDomain(rawUrl?: string | null): string | null {
  if (!rawUrl?.trim()) return null;
  try {
    return new URL(rawUrl.trim()).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

function drawCenteredMixedLine(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  y: number,
  prefix: string,
  prefixFont: string,
  prefixColor: string,
  highlight: string,
  highlightFont: string,
  highlightColor: string
) {
  ctx.textAlign = "left";
  ctx.font = prefixFont;
  const w1 = ctx.measureText(prefix).width;
  ctx.font = highlightFont;
  const w2 = ctx.measureText(highlight).width;
  const startX = centerX - (w1 + w2) / 2;

  ctx.font = prefixFont;
  ctx.fillStyle = prefixColor;
  ctx.fillText(prefix, startX, y);

  ctx.font = highlightFont;
  ctx.fillStyle = highlightColor;
  ctx.fillText(highlight, startX + w1, y);
}

interface ShareVerdictCardModalProps {
  data: VerdictCardData;
  /** Optional second source (e.g. user's own Room verdict alongside Founder's Cut) */
  alternateData?: VerdictCardData | null;
  alternateLabel?: string;
  primaryLabel?: string;
  onClose: () => void;
}

export function ShareVerdictCardModal({
  data,
  alternateData = null,
  primaryLabel = "The Founder's Cut",
  alternateLabel = "My Verdict",
  onClose,
}: ShareVerdictCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sourceMode, setSourceMode] = useState<"primary" | "alternate">(
    "primary"
  );
  const [aspect, setAspect] = useState<CardAspect>("story");
  const [showScore, setShowScore] = useState<boolean>(true);
  const [rendering, setRendering] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sharedOk, setSharedOk] = useState(false);

  const activeData =
    sourceMode === "alternate" && alternateData ? alternateData : data;
  const verdict = getVerdict(activeData.score, activeData.mediaType, {
    isClassic: isCatalogClassicMovie(
      activeData.mediaType,
      activeData.releaseYear
    ),
  });
  const palette = tierPalette(verdict.tier);
  const externalDomain = activeData.isCriticCard
    ? extractShortDomain(activeData.externalReviewUrl)
    : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    async function renderCard() {
      setRendering(true);
      const canvas = canvasRef.current;
      if (!canvas) return;

      const W = 1080;
      const H = aspect === "story" ? 1920 : 1080;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // 1. Deep cinema dark base
      ctx.fillStyle = "#08090d";
      ctx.fillRect(0, 0, W, H);

      const [posterImg, logoImg] = await Promise.all([
        loadImage(resolveCanvasImageUrl(activeData.posterUrl)),
        loadImage("/logo.png"),
      ]);
      if (cancelled) return;

      // 2. Soft blurred poster backdrop
      if (posterImg) {
        ctx.save();
        ctx.filter = "blur(48px) brightness(0.32) saturate(1.25)";
        const scale = Math.max(W / posterImg.width, H / posterImg.height) * 1.15;
        const dw = posterImg.width * scale;
        const dh = posterImg.height * scale;
        ctx.drawImage(posterImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
        ctx.restore();
      }

      // Vignette gradient overlay
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "rgba(8, 9, 13, 0.72)");
      grad.addColorStop(0.45, "rgba(8, 9, 13, 0.48)");
      grad.addColorStop(1, "rgba(8, 9, 13, 0.96)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Ambient tier glow orb (neutral purple/gold glow in Hide Score teaser mode so color never spoils the rating!)
      const radGrad = ctx.createRadialGradient(
        W / 2,
        aspect === "story" ? 720 : 420,
        60,
        W / 2,
        aspect === "story" ? 720 : 420,
        540
      );
      const ambientGlow = showScore
        ? palette.glow
        : activeData.isCriticCard
          ? "rgba(168, 85, 247, 0.28)"
          : "rgba(250, 204, 21, 0.22)";
      radGrad.addColorStop(0, ambientGlow);
      radGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = radGrad;
      ctx.fillRect(0, 0, W, H);

      if (aspect === "story") {
        // === 9:16 INSTAGRAM STORY / WHATSAPP STATUS LAYOUT ===
        // Top brand header
        if (logoImg) {
          ctx.save();
          drawRoundedRect(ctx, 84, 96, 68, 68, 16);
          ctx.clip();
          ctx.drawImage(logoImg, 84, 96, 68, 68);
          ctx.restore();
        }
        ctx.font = "900 36px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "left";
        ctx.fillText("theCineMontage", 172, 132);
        ctx.font = "700 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillStyle = "#FACC15";
        ctx.fillText("AD-FREE CINEMA VERDICTS", 172, 162);

        // Centered crisp 2:3 Poster
        const posterW = 540;
        const posterH = 810;
        const posterX = (W - posterW) / 2;
        const posterY = 230;

        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
        ctx.shadowBlur = 60;
        ctx.shadowOffsetY = 26;
        drawRoundedRect(ctx, posterX, posterY, posterW, posterH, 34);
        ctx.fillStyle = "#121521";
        ctx.fill();
        ctx.restore();

        if (posterImg) {
          ctx.save();
          drawRoundedRect(ctx, posterX, posterY, posterW, posterH, 34);
          ctx.clip();
          const pScale = Math.max(
            posterW / posterImg.width,
            posterH / posterImg.height
          );
          const pw = posterImg.width * pScale;
          const ph = posterImg.height * pScale;
          ctx.drawImage(
            posterImg,
            posterX + (posterW - pw) / 2,
            posterY + (posterH - ph) / 2,
            pw,
            ph
          );
          ctx.restore();
        }

        // Subtle poster rim
        ctx.strokeStyle = "rgba(255,255,255,0.22)";
        ctx.lineWidth = 3;
        drawRoundedRect(ctx, posterX, posterY, posterW, posterH, 34);
        ctx.stroke();

        // Title + meta
        ctx.textAlign = "center";
        ctx.font = "900 58px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillStyle = "#FFFFFF";
        const titleLines = wrapText(ctx, activeData.title, W - 140, 2);
        let curY = 1125;
        for (const line of titleLines) {
          ctx.fillText(line, W / 2, curY);
          curY += 66;
        }

        ctx.font = "700 26px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillStyle = "#A1A1AA";
        const metaLine = `${activeData.mediaType === "TV_SERIES" ? "TV SERIES" : "MOVIE"}  •  ${activeData.releaseYear}  •  ${activeData.language.toUpperCase()}`;
        ctx.fillText(metaLine, W / 2, curY + 6);

        // Verdict Scorecard Panel
        const hasExtraPillars =
          showScore &&
          !activeData.quote &&
          ((activeData.criticScore !== null &&
            activeData.criticScore !== undefined) ||
            (activeData.roomScore !== null &&
              activeData.roomScore !== undefined));
        const boxX = 84;
        const boxY = curY + 38;
        const boxW = W - 168;
        const boxH = activeData.quote ? 404 : hasExtraPillars ? 366 : 300;

        ctx.fillStyle = "rgba(16, 19, 29, 0.92)";
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 32);
        ctx.fill();
        ctx.strokeStyle = activeData.isCriticCard
          ? "rgba(192, 132, 252, 0.45)"
          : "rgba(255,255,255,0.14)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Reviewer label pill
        ctx.textAlign = "left";
        ctx.font = "800 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillStyle = activeData.isCriticCard ? "#C084FC" : "#FACC15";
        ctx.fillText(activeData.reviewerLabel.toUpperCase(), boxX + 44, boxY + 60);

        // Big score tile (or mystery "? / 5" teaser tile when Hide Score is toggled on)
        const tileW = 196;
        const tileH = 136;
        const tileX = boxX + 44;
        const tileY = boxY + 90;
        if (showScore) {
          ctx.fillStyle = palette.bg;
          drawRoundedRect(ctx, tileX, tileY, tileW, tileH, 26);
          ctx.fill();

          ctx.textAlign = "center";
          ctx.fillStyle = palette.fg;
          ctx.font = "900 68px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText(formatScore(activeData.score), tileX + tileW / 2, tileY + 84);
          ctx.font = "800 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("OUT OF 5", tileX + tileW / 2, tileY + 116);
        } else {
          ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
          drawRoundedRect(ctx, tileX, tileY, tileW, tileH, 26);
          ctx.fill();
          ctx.strokeStyle = activeData.isCriticCard
            ? "rgba(192, 132, 252, 0.55)"
            : "rgba(250, 204, 21, 0.55)";
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.textAlign = "center";
          ctx.fillStyle = activeData.isCriticCard ? "#C084FC" : "#FACC15";
          ctx.font = "900 68px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("?", tileX + tileW / 2, tileY + 84);
          ctx.fillStyle = "#D4D4D8";
          ctx.font = "800 20px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("OUT OF 5", tileX + tileW / 2, tileY + 116);
        }

        // Right of score tile: Critics show their own outlet/byline (no editorial tagline!);
        // Founder's Cut & The Room show theCineMontage watch verdict (or teaser line when score hidden)!
        ctx.textAlign = "left";
        if (activeData.isCriticCard) {
          const outletHeading =
            activeData.criticPublication?.trim() ||
            activeData.reviewerLabel.replace(/^★\s*APPROVED CRITIC\s*•\s*/i, "").trim();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "900 34px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          const outletLines = wrapText(ctx, outletHeading, boxW - tileW - 120, 2);
          let oy = tileY + 54;
          for (const ol of outletLines) {
            ctx.fillText(ol, tileX + tileW + 34, oy);
            oy += 42;
          }
          ctx.fillStyle = "#C084FC";
          ctx.font = "700 23px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText(
            showScore ? "★ Approved Critic Review" : "★ Approved Critic · Tap to See Score",
            tileX + tileW + 34,
            oy + 4
          );
        } else if (!showScore) {
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "900 32px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("No-Spoiler Verdict Teaser", tileX + tileW + 34, tileY + 56);
          ctx.fillStyle = "#FACC15";
          ctx.font = "700 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("See the full score & watch call", tileX + tileW + 34, tileY + 98);
        } else {
          ctx.fillStyle = palette.accent;
          ctx.font = "900 32px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          const verdictLines = wrapText(
            ctx,
            verdict.message,
            boxW - tileW - 120,
            3
          );
          let vy = tileY + 48;
          for (const vline of verdictLines) {
            ctx.fillText(vline, tileX + tileW + 34, vy);
            vy += 42;
          }
        }

        // Optional quote OR sleek Critics / The Room mini-strip (only when rated!)
        if (activeData.quote) {
          ctx.fillStyle = "#E4E4E7";
          ctx.font =
            "italic 600 27px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          const qLines = wrapText(ctx, `“${activeData.quote}”`, boxW - 88, 3);
          let qy = tileY + tileH + 54;
          for (const ql of qLines) {
            ctx.fillText(ql, boxX + 44, qy);
            qy += 38;
          }
        } else if (hasExtraPillars) {
          const stripY = tileY + tileH + 34;
          const parts: Array<{ text: string; color: string; bg: string; border: string }> = [];
          if (activeData.criticScore !== null && activeData.criticScore !== undefined) {
            parts.push({
              text: `★ CRITICS  ${formatScore(activeData.criticScore)}/5${activeData.criticCount ? ` (${activeData.criticCount})` : ""}`,
              color: "#E9D5FF",
              bg: "rgba(168, 85, 247, 0.22)",
              border: "rgba(192, 132, 252, 0.45)",
            });
          }
          if (activeData.roomScore !== null && activeData.roomScore !== undefined) {
            parts.push({
              text: `THE ROOM  ${formatScore(activeData.roomScore)}/5${activeData.roomCount ? ` (${activeData.roomCount})` : ""}`,
              color: "#C7D2FE",
              bg: "rgba(99, 102, 241, 0.22)",
              border: "rgba(129, 140, 248, 0.45)",
            });
          }

          ctx.font = "800 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          let pillX = boxX + 44;
          for (const part of parts) {
            const tw = ctx.measureText(part.text).width;
            const pw = tw + 40;
            const ph = 48;
            ctx.fillStyle = part.bg;
            drawRoundedRect(ctx, pillX, stripY, pw, ph, 14);
            ctx.fill();
            ctx.strokeStyle = part.border;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.textAlign = "left";
            ctx.fillStyle = part.color;
            ctx.fillText(part.text, pillX + 20, stripY + 32);
            pillX += pw + 18;
          }
        }

        // Footer CTA — Co-branded when Approved Critic has an external website review URL!
        if (activeData.isCriticCard && externalDomain) {
          ctx.textAlign = "center";
          ctx.fillStyle = "#A1A1AA";
          ctx.font = "800 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("CHECK OUT THE REVIEW", W / 2, H - 152);

          drawCenteredMixedLine(
            ctx,
            W / 2,
            H - 104,
            "Full review at ",
            "600 27px -apple-system, BlinkMacSystemFont, Inter, sans-serif",
            "#D4D4D8",
            externalDomain,
            "900 29px -apple-system, BlinkMacSystemFont, Inter, sans-serif",
            "#C084FC"
          );

          drawCenteredMixedLine(
            ctx,
            W / 2,
            H - 58,
            "Quick scores & 2–3 line verdicts on ",
            "600 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif",
            "#A1A1AA",
            "thecinemontage.com",
            "900 26px -apple-system, BlinkMacSystemFont, Inter, sans-serif",
            "#FACC15"
          );
        } else {
          ctx.textAlign = "center";
          ctx.fillStyle = "#A1A1AA";
          ctx.font = "700 26px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("Read full verdict at", W / 2, H - 115);
          ctx.fillStyle = "#FACC15";
          ctx.font = "900 34px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("thecinemontage.com", W / 2, H - 70);
        }
      } else {
        // === 1:1 SQUARE LAYOUT (X / Feed / WhatsApp) ===
        // Top header
        if (logoImg) {
          ctx.save();
          drawRoundedRect(ctx, 64, 58, 56, 56, 14);
          ctx.clip();
          ctx.drawImage(logoImg, 64, 58, 56, 56);
          ctx.restore();
        }
        ctx.textAlign = "left";
        ctx.font = "900 30px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("theCineMontage", 138, 88);
        ctx.font = "700 18px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillStyle = activeData.isCriticCard ? "#C084FC" : "#FACC15";
        ctx.fillText(activeData.reviewerLabel.toUpperCase(), 138, 114);

        // Left poster
        const posterW = 360;
        const posterH = 540;
        const posterX = 64;
        const posterY = 166;
        if (posterImg) {
          ctx.save();
          drawRoundedRect(ctx, posterX, posterY, posterW, posterH, 26);
          ctx.clip();
          const pScale = Math.max(
            posterW / posterImg.width,
            posterH / posterImg.height
          );
          const pw = posterImg.width * pScale;
          const ph = posterImg.height * pScale;
          ctx.drawImage(
            posterImg,
            posterX + (posterW - pw) / 2,
            posterY + (posterH - ph) / 2,
            pw,
            ph
          );
          ctx.restore();
        }
        ctx.strokeStyle = "rgba(255,255,255,0.2)";
        ctx.lineWidth = 2.5;
        drawRoundedRect(ctx, posterX, posterY, posterW, posterH, 26);
        ctx.stroke();

        // Right column
        const rx = 468;
        const rw = W - rx - 64;
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "900 48px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        const tLines = wrapText(ctx, activeData.title, rw, 2);
        let ry = 220;
        for (const tl of tLines) {
          ctx.fillText(tl, rx, ry);
          ry += 56;
        }

        ctx.fillStyle = "#A1A1AA";
        ctx.font = "700 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillText(
          `${activeData.mediaType === "TV_SERIES" ? "TV SERIES" : "MOVIE"} • ${activeData.releaseYear} • ${activeData.language}`,
          rx,
          ry + 6
        );

        // Score tile (or mystery "? / 5" teaser tile when Hide Score is toggled on)
        const tileY = ry + 42;
        if (showScore) {
          ctx.fillStyle = palette.bg;
          drawRoundedRect(ctx, rx, tileY, 178, 122, 24);
          ctx.fill();

          ctx.textAlign = "center";
          ctx.fillStyle = palette.fg;
          ctx.font = "900 60px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText(formatScore(activeData.score), rx + 89, tileY + 74);
          ctx.font = "800 18px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("OUT OF 5", rx + 89, tileY + 104);
        } else {
          ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
          drawRoundedRect(ctx, rx, tileY, 178, 122, 24);
          ctx.fill();
          ctx.strokeStyle = activeData.isCriticCard
            ? "rgba(192, 132, 252, 0.55)"
            : "rgba(250, 204, 21, 0.55)";
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.textAlign = "center";
          ctx.fillStyle = activeData.isCriticCard ? "#C084FC" : "#FACC15";
          ctx.font = "900 60px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("?", rx + 89, tileY + 74);
          ctx.fillStyle = "#D4D4D8";
          ctx.font = "800 18px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("OUT OF 5", rx + 89, tileY + 104);
        }

        // Verdict text (hidden on Approved Critic cards & in Hide Score teaser mode!)
        ctx.textAlign = "left";
        if (activeData.isCriticCard) {
          const outletHeading =
            activeData.criticPublication?.trim() ||
            activeData.reviewerLabel.replace(/^★\s*APPROVED CRITIC\s*•\s*/i, "").trim();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "900 30px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          const outletLines = wrapText(ctx, outletHeading, rw, 2);
          let oy = tileY + 166;
          for (const ol of outletLines) {
            ctx.fillText(ol, rx, oy);
            oy += 38;
          }
          ctx.fillStyle = "#C084FC";
          ctx.font = "700 21px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText(
            showScore ? "★ Approved Critic Review" : "★ Approved Critic · See Score Online",
            rx,
            oy + 4
          );
        } else if (!showScore) {
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "800 28px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("No-Spoiler Verdict Teaser", rx, tileY + 168);
          ctx.fillStyle = "#FACC15";
          ctx.font = "700 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("Tap link to see full score", rx, tileY + 206);
        } else {
          ctx.fillStyle = palette.accent;
          ctx.font = "800 28px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          const vLines = wrapText(ctx, verdict.message, rw, 2);
          let vy = tileY + 168;
          for (const vl of vLines) {
            ctx.fillText(vl, rx, vy);
            vy += 38;
          }
        }

        if (activeData.quote) {
          ctx.fillStyle = "#E4E4E7";
          ctx.font =
            "italic 600 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          const qLines = wrapText(ctx, `“${activeData.quote}”`, W - 128, 3);
          let qy = 768;
          for (const ql of qLines) {
            ctx.fillText(ql, 64, qy);
            qy += 36;
          }
        } else if (
          showScore &&
          ((activeData.criticScore !== null &&
            activeData.criticScore !== undefined) ||
            (activeData.roomScore !== null && activeData.roomScore !== undefined))
        ) {
          const stripY = 760;
          const parts: Array<{ text: string; color: string; bg: string; border: string }> = [];
          if (activeData.criticScore !== null && activeData.criticScore !== undefined) {
            parts.push({
              text: `★ CRITICS  ${formatScore(activeData.criticScore)}/5${activeData.criticCount ? ` (${activeData.criticCount})` : ""}`,
              color: "#E9D5FF",
              bg: "rgba(168, 85, 247, 0.22)",
              border: "rgba(192, 132, 252, 0.45)",
            });
          }
          if (activeData.roomScore !== null && activeData.roomScore !== undefined) {
            parts.push({
              text: `THE ROOM  ${formatScore(activeData.roomScore)}/5${activeData.roomCount ? ` (${activeData.roomCount})` : ""}`,
              color: "#C7D2FE",
              bg: "rgba(99, 102, 241, 0.22)",
              border: "rgba(129, 140, 248, 0.45)",
            });
          }

          ctx.font = "800 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          let pillX = 64;
          for (const part of parts) {
            const tw = ctx.measureText(part.text).width;
            const pw = tw + 40;
            const ph = 48;
            ctx.fillStyle = part.bg;
            drawRoundedRect(ctx, pillX, stripY, pw, ph, 14);
            ctx.fill();
            ctx.strokeStyle = part.border;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.textAlign = "left";
            ctx.fillStyle = part.color;
            ctx.fillText(part.text, pillX + 20, stripY + 32);
            pillX += pw + 18;
          }
        }

        // Bottom strip — Co-branded when Approved Critic has an external review link!
        if (activeData.isCriticCard && externalDomain) {
          ctx.textAlign = "left";
          ctx.font = "600 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillStyle = "#D4D4D8";
          const l1 = "Check out the full review at ";
          ctx.fillText(l1, 64, H - 82);
          const l1w = ctx.measureText(l1).width;
          ctx.font = "900 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillStyle = "#C084FC";
          ctx.fillText(externalDomain, 64 + l1w, H - 82);

          ctx.font = "600 21px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillStyle = "#A1A1AA";
          const l2 = "Quick scores & 2–3 line verdicts on ";
          ctx.fillText(l2, 64, H - 44);
          const l2w = ctx.measureText(l2).width;
          ctx.font = "900 23px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillStyle = "#FACC15";
          ctx.fillText("thecinemontage.com", 64 + l2w, H - 44);
        } else {
          ctx.textAlign = "left";
          ctx.fillStyle = "#FACC15";
          ctx.font = "900 28px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("thecinemontage.com", 64, H - 56);
          ctx.textAlign = "right";
          ctx.fillStyle = "#A1A1AA";
          ctx.font = "700 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
          ctx.fillText("100% Ad-Free Reviews", W - 64, H - 56);
        }
      }

      if (!cancelled) {
        setPreviewUrl(canvas.toDataURL("image/png"));
        setRendering(false);
      }
    }

    renderCard();
    return () => {
      cancelled = true;
    };
  }, [aspect, activeData, palette, verdict.message, externalDomain, showScore]);

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.download = `thecinemontage-${activeData.slug}-${aspect}.png`;
    link.href = previewUrl;
    link.click();
  };

  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `thecinemontage-${activeData.slug}.png`, {
        type: "image/png",
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          const shareCaption =
            activeData.isCriticCard && activeData.externalReviewUrl
              ? `Check out the review for "${activeData.title}"!\nFull review: ${activeData.externalReviewUrl}\nQuick scores & 2–3 line verdicts: https://thecinemontage.com/title/${activeData.slug}`
              : `Check out the verdict for ${activeData.title} on theCineMontage! https://thecinemontage.com/title/${activeData.slug}`;
          await navigator.share({
            files: [file],
            title: `${activeData.title} — theCineMontage Verdict`,
            text: shareCaption,
          });
          setSharedOk(true);
          setTimeout(() => setSharedOk(false), 2000);
        } catch (err) {
          // User dismissed/cancelled the native Share sheet — do NOT trigger a download!
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          // Only fall back to download if share truly isn't supported at runtime
          if (err instanceof DOMException && err.name === "NotAllowedError") {
            return;
          }
          handleDownload();
        }
        return;
      }
      // Browser doesn't support file sharing (e.g. desktop Chrome) -> clean download fallback
      handleDownload();
    }, "image/png");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex flex-col w-full max-w-2xl max-h-[92vh] rounded-3xl border border-yellow-400/25 bg-[#0e111a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4 bg-[#131724]">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-yellow-400" />
            <h3 className="text-sm sm:text-base font-black text-white">
              Share Verdict Card — {data.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Source + Aspect ratio toggles */}
        <div className="flex flex-wrap items-center justify-center gap-2 px-5 pt-4">
          {alternateData && (
            <div className="inline-flex rounded-full border border-white/15 bg-[#080a10] p-0.5 mr-1">
              <button
                type="button"
                onClick={() => setSourceMode("primary")}
                className={`rounded-full px-3.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                  sourceMode === "primary"
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {primaryLabel}
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("alternate")}
                className={`rounded-full px-3.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                  sourceMode === "alternate"
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {alternateLabel}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setAspect("story")}
            className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              aspect === "story"
                ? "bg-yellow-400 text-black"
                : "border border-white/15 bg-white/5 text-zinc-300 hover:text-white"
            }`}
          >
            Story / Status (9:16)
          </button>
          <button
            type="button"
            onClick={() => setAspect("square")}
            className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              aspect === "square"
                ? "bg-yellow-400 text-black"
                : "border border-white/15 bg-white/5 text-zinc-300 hover:text-white"
            }`}
          >
            Square / X (1:1)
          </button>
          <button
            type="button"
            onClick={() => setShowScore((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              !showScore
                ? "border border-purple-400/55 bg-purple-500/20 text-purple-200"
                : "border border-white/15 bg-white/5 text-zinc-300 hover:text-white"
            }`}
            title="Toggle score visibility for a no-spoiler teaser card"
          >
            {showScore ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Hide Score
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                Show Score
              </>
            )}
          </button>
        </div>

        {/* Canvas preview */}
        <div className="flex-1 overflow-y-auto flex items-center justify-center p-5">
          <canvas ref={canvasRef} className="hidden" />
          {rendering || !previewUrl ? (
            <div className="flex flex-col items-center gap-3 py-16 text-zinc-400">
              <Loader2 className="h-7 w-7 animate-spin text-yellow-400" />
              <p className="text-xs font-semibold">
                Rendering HD cinema card…
              </p>
            </div>
          ) : (
            <img
              src={previewUrl}
              alt={`${data.title} verdict card preview`}
              className={`rounded-2xl border border-white/15 shadow-2xl object-contain ${
                aspect === "story" ? "max-h-[54vh]" : "max-h-[50vh]"
              }`}
            />
          )}
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-5 py-4 bg-[#121623]">
          <button
            type="button"
            disabled={rendering || !previewUrl}
            onClick={handleDownload}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 py-3 text-sm font-black text-black hover:bg-yellow-300 disabled:opacity-50 transition cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Download HD PNG
          </button>
          <button
            type="button"
            disabled={rendering || !previewUrl}
            onClick={handleNativeShare}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-3 text-sm font-bold text-white hover:border-yellow-400/50 hover:bg-white/10 disabled:opacity-50 transition cursor-pointer"
          >
            {sharedOk ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                Shared!
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" />
                Share to Stories / Apps
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
