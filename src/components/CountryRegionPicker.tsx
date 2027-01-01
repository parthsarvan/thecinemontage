"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Check, Search, X } from "lucide-react";
import {
  TICKET_REGION_OPTIONS,
  getTicketRegionOption,
  type TicketRegionCode,
} from "@/lib/ticketLinks";

interface CountryRegionPickerProps {
  region: TicketRegionCode;
  counts: Partial<Record<TicketRegionCode, number>>;
  onChange: (region: TicketRegionCode) => void;
  align?: "left" | "right";
  size?: "sm" | "md";
}

export function CountryRegionPicker({
  region,
  counts,
  onChange,
  align = "right",
  size = "sm",
}: CountryRegionPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const active = getTicketRegionOption(region);
  const activeCount = counts[region] ?? 0;

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = TICKET_REGION_OPTIONS.filter((opt) => {
      if (!q) return true;
      return (
        opt.label.toLowerCase().includes(q) ||
        opt.shortLabel.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q)
      );
    });

    // Keep Global at the top when searching is empty, followed by countries with active movies first
    return [...list].sort((a, b) => {
      if (a.code === region) return -1;
      if (b.code === region) return 1;
      if (a.code === "GLOBAL") return 1;
      if (b.code === "GLOBAL") return -1;
      const ca = counts[a.code] ?? 0;
      const cb = counts[b.code] ?? 0;
      if ((cb > 0 ? 1 : 0) !== (ca > 0 ? 1 : 0)) {
        return (cb > 0 ? 1 : 0) - (ca > 0 ? 1 : 0);
      }
      return a.label.localeCompare(b.label);
    });
  }, [search, counts, region]);

  const handleSelect = (code: TicketRegionCode) => {
    onChange(code);
    setOpen(false);
    setSearch("");
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#10131d] font-bold text-white hover:border-yellow-400/50 transition cursor-pointer shadow-sm ${
          size === "md"
            ? "px-4 py-2 text-xs sm:text-sm"
            : "px-3.5 py-1.5 text-xs"
        }`}
      >
        <span className="text-base leading-none" aria-hidden="true">
          {active.flag}
        </span>
        <span className="whitespace-nowrap">
          {active.code === "GLOBAL" ? "Global" : active.label}
        </span>
        {activeCount > 0 && (
          <span className="rounded-full bg-yellow-400/15 border border-yellow-400/35 px-1.5 py-0.5 text-[10px] font-black text-yellow-300 tabular-nums leading-none">
            {activeCount}
          </span>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 text-zinc-400 transition-transform ${
            open ? "rotate-180 text-yellow-300" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute z-40 mt-2 w-72 rounded-2xl border border-white/15 bg-[#0e111b] shadow-2xl shadow-black/60 overflow-hidden ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          {/* Search Bar */}
          <div className="p-2.5 border-b border-white/10">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search country..."
                className="w-full rounded-xl border border-white/10 bg-[#08090d] pl-8 pr-7 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-yellow-400/60 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* Country List */}
          <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
            {filteredOptions.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-zinc-500">
                No matching countries
              </p>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.code === region;
                const count = counts[opt.code] ?? 0;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt.code)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                      isSelected
                        ? "bg-yellow-400/15 text-yellow-200 border border-yellow-400/35"
                        : "text-zinc-200 hover:bg-white/[0.06] border border-transparent"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="text-base leading-none shrink-0" aria-hidden="true">
                        {opt.flag}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {count > 0 ? (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                            isSelected
                              ? "bg-yellow-400 text-black"
                              : "bg-white/8 text-zinc-300"
                          }`}
                        >
                          {count}
                        </span>
                      ) : (
                        <span className="text-[10px] text-zinc-500">Global</span>
                      )}
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-yellow-300" />
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
