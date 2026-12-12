"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Diamond,
} from "lucide-react";

import { cn } from "@/lib/utils";
import {
  NEUTRAL_PROPERTY_COLOR,
  type PropertyColor,
} from "@/lib/propertyColors";
import {
  addDays,
  barClipPath,
  eachDate,
  endOfMonth,
  formatStayDate,
  kindLabel,
  monthCells,
  placeStays,
  startOfMonth,
  startOfWeek,
  stayOccupiesDate,
  toDateKey,
  todayKey,
  type CalendarStay,
} from "@/lib/calendarStays";

type CalendarView = "timeline" | "month";
type TimelineSpan = "week" | "month";

interface CalendarProperty {
  id: string;
  name: string;
  address?: string | null;
}

interface StayCalendarProps {
  properties: CalendarProperty[];
  stays: CalendarStay[];
  colors: Map<string, PropertyColor>;
  loading: boolean;
  selectedPropertyId: string;
  onPropertyChange: (propertyId: string) => void;
  onOpenStay: (stay: CalendarStay) => void;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function StayCalendar({
  properties,
  stays,
  colors,
  loading,
  selectedPropertyId,
  onPropertyChange,
  onOpenStay,
}: StayCalendarProps) {
  const [view, setView] = useState<CalendarView>("timeline");
  const [span, setSpan] = useState<TimelineSpan>("week");
  const [anchor, setAnchor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [showCancelled, setShowCancelled] = useState(true);
  const [compact, setCompact] = useState(false);
  const [containerWidth, setContainerWidth] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [hover, setHover] = useState<{
    stay: CalendarStay;
    left: number;
    top: number;
  } | null>(null);
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const todayColumnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const apply = () => setCompact(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  const visibleProperties = useMemo(() => {
    if (selectedPropertyId === "all") {
      return properties;
    }

    return properties.filter((property) => property.id === selectedPropertyId);
  }, [properties, selectedPropertyId]);

  const displayedStays = useMemo(() => {
    const allowed = new Set(visibleProperties.map((property) => property.id));

    return stays.filter(
      (stay) =>
        allowed.has(stay.propertyId) &&
        (showCancelled || stay.kind !== "cancelled"),
    );
  }, [showCancelled, stays, visibleProperties]);

  const today = todayKey();
  const propertyColumn = compact ? 148 : 228;

  const timelineDays = useMemo(() => {
    if (span === "month") {
      return eachDate(startOfMonth(anchor), endOfMonth(anchor).getDate());
    }

    return eachDate(startOfWeek(anchor), 7);
  }, [anchor, span]);

  const dayWidth = useMemo(() => {
    const minimum = compact ? 40 : 52;
    const available = Math.max(0, containerWidth - propertyColumn);
    const fitted = Math.floor(available / Math.max(timelineDays.length, 1));

    if (!containerWidth) {
      return compact ? 42 : 58;
    }

    if (span === "week" && view === "timeline") {
      return Math.max(compact ? 28 : minimum, fitted);
    }

    return Math.max(minimum, Math.min(compact ? 56 : 72, fitted));
  }, [compact, containerWidth, propertyColumn, span, timelineDays.length, view]);

  const timelineStart = toDateKey(timelineDays[0] ?? anchor);
  const timelineEnd = toDateKey(
    timelineDays[timelineDays.length - 1] ?? anchor,
  );

  const monthDays = useMemo(() => monthCells(anchor), [anchor]);

  const title = useMemo(() => {
    if (view === "month" || span === "month") {
      return anchor.toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
      });
    }

    const start = timelineDays[0];
    const end = timelineDays[timelineDays.length - 1];

    if (!start || !end) {
      return "";
    }

    const sameMonth =
      start.getMonth() === end.getMonth() &&
      start.getFullYear() === end.getFullYear();

    if (sameMonth) {
      return `${start.getDate()}–${end.getDate()} ${start.toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
      })}`;
    }

    const startLabel = start.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
    const endLabel = end.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    return `${startLabel} – ${endLabel}`;
  }, [anchor, span, timelineDays, view]);

  useEffect(() => {
    const node = scrollRef.current;

    if (!node || view !== "timeline") return;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      setContainerWidth(Math.round(width));
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, properties.length, view]);

  useEffect(() => {
    if (view !== "timeline") return;

    const scroller = scrollRef.current;
    const column = todayColumnRef.current;

    if (!scroller || !column) return;

    if (compact && span === "week") {
      scroller.scrollTo({ left: 0 });
      return;
    }

    const left =
      column.offsetLeft -
      propertyColumn -
      scroller.clientWidth / 2 +
      column.clientWidth / 2;

    scroller.scrollTo({
      left: Math.max(0, left),
      behavior: "smooth",
    });
  }, [compact, dayWidth, propertyColumn, span, timelineStart, view]);

  function shift(direction: -1 | 1) {
    setActiveDay(null);

    if (view === "month" || span === "month") {
      setAnchor(
        new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1),
      );
      return;
    }

    setAnchor(addDays(anchor, direction * 7));
  }

  function jumpToToday() {
    const now = new Date();
    setAnchor(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
    setActiveDay(null);
  }

  function colorFor(propertyId: string): PropertyColor {
    return colors.get(propertyId) ?? NEUTRAL_PROPERTY_COLOR;
  }

  function propertyName(propertyId: string) {
    return (
      properties.find((property) => property.id === propertyId)?.name ||
      "Property"
    );
  }

  function openHover(stay: CalendarStay, target: HTMLElement) {
    if (!window.matchMedia("(hover: hover)").matches) return;

    const rect = target.getBoundingClientRect();
    const width = 248;
    let left = rect.left;
    let top = rect.bottom + 8;

    if (left + width > window.innerWidth - 12) {
      left = window.innerWidth - width - 12;
    }

    if (top + 150 > window.innerHeight) {
      top = Math.max(8, rect.top - 150);
    }

    setHover({
      stay,
      left: Math.max(8, left),
      top,
    });
  }

  const turnoverDays = useMemo(() => {
    const days = new Set<string>();

    for (const stay of displayedStays) {
      if (stay.turnoverIn) days.add(stay.checkIn);
      if (stay.turnoverOut) days.add(stay.checkOut);
    }

    return days;
  }, [displayedStays]);

  const activeDayStays = activeDay
    ? displayedStays.filter((stay) => stayOccupiesDate(stay, activeDay))
    : [];

  return (
    <section className="overflow-hidden rounded-3xl border border-[#E7E1D6] bg-white shadow-[0_10px_30px_rgba(40,32,18,0.05)]">
      <div className="space-y-4 border-b border-[#EFEAE2] p-4 sm:p-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-[#F4F1EA] p-1">
              <SegmentButton
                active={view === "timeline"}
                onClick={() => {
                  setView("timeline");
                  setActiveDay(null);
                }}
              >
                Timeline
              </SegmentButton>
              <SegmentButton
                active={view === "month"}
                onClick={() => {
                  setView("month");
                  setActiveDay(null);
                }}
              >
                Month
              </SegmentButton>
            </div>

            {view === "timeline" && (
              <div className="inline-flex rounded-xl bg-[#F4F1EA] p-1">
                <SegmentButton
                  active={span === "week"}
                  onClick={() => setSpan("week")}
                >
                  Week
                </SegmentButton>
                <SegmentButton
                  active={span === "month"}
                  onClick={() => setSpan("month")}
                >
                  Month
                </SegmentButton>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="inline-flex items-center rounded-xl border border-[#E7E1D6] bg-white p-1">
              <IconButton label="Previous" onClick={() => shift(-1)}>
                <ChevronLeft size={16} />
              </IconButton>
              <button
                type="button"
                onClick={jumpToToday}
                className="rounded-lg px-3 py-1.5 text-sm font-semibold text-[#3C3832] hover:bg-[#F7F4EE]"
              >
                Today
              </button>
              <IconButton label="Next" onClick={() => shift(1)}>
                <ChevronRight size={16} />
              </IconButton>
            </div>

            <h2 className="min-w-0 text-lg font-semibold tracking-[-0.03em] text-[#171614] sm:text-xl">
              {title}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <FilterChip
            active={selectedPropertyId === "all"}
            onClick={() => onPropertyChange("all")}
          >
            All homes
          </FilterChip>

          {properties.map((property) => {
            const color = colorFor(property.id);

            return (
              <FilterChip
                key={property.id}
                active={selectedPropertyId === property.id}
                onClick={() => onPropertyChange(property.id)}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: color.solid }}
                />
                <span className="max-w-[240px] text-left leading-snug sm:truncate">
                  {property.name}
                </span>
              </FilterChip>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#6F675C]">
          <LegendSwatch
            className="bg-[#3C3832]"
            label="Solid · Airbnb"
          />
          <LegendSwatch
            className="border border-[#3C3832] bg-white"
            label="Outline · offline"
          />
          <LegendSwatch
            className="border border-[#E4DDD0]"
            label="Striped · blocked"
            striped
          />
          <span className="inline-flex items-center gap-1.5">
            <Diamond size={12} className="text-[#A56B12]" fill="#E8C56B" />
            Same-day turnover
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#171614]" />
            Today
          </span>
          <button
            type="button"
            onClick={() => setShowCancelled((value) => !value)}
            className={cn(
              "rounded-full border px-2.5 py-1 font-medium",
              showCancelled
                ? "border-[#E4D5D2] bg-[#FBF6F5] text-[#8A3B2E]"
                : "border-[#E7E1D6] bg-white text-[#8C857A]",
            )}
          >
            {showCancelled ? "Cancelled shown" : "Cancelled hidden"}
          </button>
        </div>
      </div>

      {loading && properties.length === 0 ? (
        <div className="px-6 py-20 text-center text-sm text-[#8C857A]">
          Loading the calendar…
        </div>
      ) : properties.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <p className="font-medium text-[#171614]">No homes yet</p>
          <p className="mt-1 text-sm text-[#8C857A]">
            Properties from your account will appear here as soon as they exist.
          </p>
        </div>
      ) : visibleProperties.length === 0 ? (
        <div className="px-6 py-20 text-center text-sm text-[#8C857A]">
          That home is no longer on this account.
        </div>
      ) : view === "timeline" ? (
        <div
          ref={scrollRef}
          onScroll={(event) => {
            const next = event.currentTarget.scrollLeft;
            setScrollLeft((current) =>
              Math.abs(current - next) < 1 ? current : next,
            );
          }}
          className="max-h-[72vh] overflow-auto overscroll-x-contain"
        >
          <div
            style={{
              width: propertyColumn + timelineDays.length * dayWidth,
              minWidth: "100%",
            }}
          >
            <div className="sticky top-0 z-30 flex border-b border-[#EFEAE2] bg-[#FBFAF7]">
              <div
                className="sticky left-0 z-40 flex items-end border-r border-[#EFEAE2] bg-[#FBFAF7] px-3 pb-3 shadow-[8px_0_12px_-10px_rgba(40,32,18,0.35)] sm:px-4"
                style={{ width: propertyColumn }}
              >
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8C857A]">
                  {visibleProperties.length === 1 ? "Home" : "Homes"}
                </span>
              </div>

              {timelineDays.map((day) => {
                const key = toDateKey(day);
                const isToday = key === today;
                const weekend = day.getDay() === 0 || day.getDay() === 6;

                return (
                  <div
                    key={key}
                    ref={isToday ? todayColumnRef : undefined}
                    className={cn(
                      "shrink-0 px-1 py-2 text-center",
                      weekend && "bg-[#F7F4EE]",
                      isToday && "bg-[#F8F1DE]",
                    )}
                    style={{ width: dayWidth }}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8C857A]">
                      {WEEKDAYS[day.getDay()]}
                    </div>
                    <div
                      className={cn(
                        "mx-auto mt-1 flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold",
                        isToday
                          ? "bg-[#171614] text-white"
                          : "text-[#2C2926]",
                      )}
                    >
                      {day.getDate()}
                    </div>
                    {isToday ? (
                      <div className="mt-1 text-[9px] font-bold uppercase tracking-[0.14em] text-[#8C5A0C]">
                        Today
                      </div>
                    ) : (
                      <div className="mt-1 h-[13px] text-[9px] font-semibold uppercase tracking-[0.08em] text-[#C4B59A]">
                        {day.getDate() === 1 || day === timelineDays[0]
                          ? day.toLocaleDateString("en-GB", { month: "short" })
                          : ""}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {visibleProperties.map((property) => {
              const propertyStays = displayedStays.filter(
                (stay) => stay.propertyId === property.id,
              );
              const { placed, laneCount } = placeStays(
                propertyStays,
                timelineStart,
                timelineEnd,
                dayWidth,
              );
              const rowHeight = Math.max(78, laneCount * 38 + 18);
              const color = colorFor(property.id);

              return (
                <div
                  key={property.id}
                  className="flex border-b border-[#F1ECE4] last:border-b-0"
                >
                  <div
                    className="sticky left-0 z-20 flex items-center gap-2 border-r border-[#EFEAE2] bg-white px-3 shadow-[8px_0_12px_-10px_rgba(40,32,18,0.35)] sm:gap-3 sm:px-4"
                    style={{ width: propertyColumn, minHeight: rowHeight }}
                  >
                    <span
                      className="h-8 w-1 shrink-0 rounded-full"
                      style={{ backgroundColor: color.solid }}
                    />
                    <div className="min-w-0">
                      <p className="line-clamp-3 text-[13px] font-semibold leading-snug text-[#171614] sm:text-sm">
                        {property.name}
                      </p>
                      {property.address && (
                        <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#8C857A] sm:text-[11px]">
                          {property.address}
                        </p>
                      )}
                    </div>
                  </div>

                  <div
                    className="relative z-0"
                    style={{
                      width: timelineDays.length * dayWidth,
                      height: rowHeight,
                    }}
                  >
                    {timelineDays.map((day, index) => {
                      const key = toDateKey(day);
                      const isToday = key === today;
                      const weekend = day.getDay() === 0 || day.getDay() === 6;

                      return (
                        <div
                          key={key}
                          className="absolute top-0 bottom-0"
                          style={{
                            left: index * dayWidth,
                            width: dayWidth,
                            background: isToday
                              ? "rgba(232, 197, 107, 0.18)"
                              : weekend
                                ? "#FCFAF6"
                                : "transparent",
                            boxShadow: isToday
                              ? "inset 0 0 0 1px rgba(166, 122, 28, 0.18)"
                              : undefined,
                          }}
                        />
                      );
                    })}

                    {placed.length === 0 && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-[#C9C1B4]">
                        Available
                      </div>
                    )}

                    {placed.map((item) => (
                      <StayBar
                        key={item.stay.id}
                        stay={item.stay}
                        color={color}
                        left={item.left}
                        width={item.width}
                        top={10 + item.lane * 38}
                        labelInset={Math.min(
                          Math.max(0, scrollLeft - item.left),
                          Math.max(0, item.width - 48),
                        )}
                        continuesBefore={item.continuesBefore}
                        continuesAfter={item.continuesAfter}
                        onOpen={() => onOpenStay(item.stay)}
                        onHover={(target) => openHover(item.stay, target)}
                        onLeave={() => setHover(null)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-7 gap-px bg-[#E7E1D6]">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="bg-[#FBFAF7] px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8C857A] sm:text-[11px]"
              >
                <span className="sm:hidden">{day.slice(0, 1)}</span>
                <span className="hidden sm:inline">{day}</span>
              </div>
            ))}

            {monthDays.map((day) => {
              const key = toDateKey(day);
              const inMonth = day.getMonth() === anchor.getMonth();
              const isToday = key === today;
              const dayStays = displayedStays.filter((stay) =>
                stayOccupiesDate(stay, key),
              );
              const visiblePills = dayStays.slice(0, 3);
              const extra = dayStays.length - visiblePills.length;

              return (
                <div
                  key={key}
                  className={cn(
                    "min-h-[76px] bg-white p-1 sm:min-h-[124px] sm:p-2",
                    !inMonth && "bg-[#FBFAF7]",
                    isToday && "bg-[#FBF7EC]",
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveDay((current) => (current === key ? null : key))
                      }
                      className={cn(
                        "flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold sm:text-sm",
                        isToday
                          ? "bg-[#171614] text-white"
                          : inMonth
                            ? "text-[#2C2926] hover:bg-[#F4F1EA]"
                            : "text-[#C4BDB2]",
                      )}
                      aria-label={`Show stays on ${formatStayDate(key)}`}
                    >
                      {day.getDate()}
                    </button>

                    {turnoverDays.has(key) && (
                      <Diamond
                        size={11}
                        className="hidden text-[#A56B12] sm:block"
                        fill="#E8C56B"
                        aria-label="Same-day turnover"
                      />
                    )}
                  </div>

                  <div className="mt-1 space-y-0.5 md:hidden">
                    {dayStays.slice(0, 2).map((stay) => (
                      <button
                        key={stay.id}
                        type="button"
                        onClick={() => onOpenStay(stay)}
                        className="block w-full truncate rounded px-1 py-0.5 text-left text-[9px] font-semibold leading-tight"
                        style={stayAppearance(stay, colorFor(stay.propertyId))}
                      >
                        {stay.guestName}
                      </button>
                    ))}
                    {dayStays.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setActiveDay(key)}
                        className="px-0.5 text-[9px] font-semibold text-[#6F675C]"
                      >
                        +{dayStays.length - 2}
                      </button>
                    )}
                  </div>

                  <div className="mt-1 hidden space-y-1 md:block">
                    {visiblePills.map((stay) => (
                      <StayPill
                        key={stay.id}
                        stay={stay}
                        color={colorFor(stay.propertyId)}
                        propertyName={propertyName(stay.propertyId)}
                        onOpen={() => onOpenStay(stay)}
                        onHover={(target) => openHover(stay, target)}
                        onLeave={() => setHover(null)}
                      />
                    ))}

                    {extra > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveDay(key)}
                        className="px-1 text-[11px] font-semibold text-[#6F675C] hover:text-[#171614]"
                      >
                        +{extra} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {activeDay && (
            <div className="border-t border-[#EFEAE2] bg-[#FCFAF7] p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#171614]">
                    {formatStayDate(activeDay)}
                  </p>
                  <p className="text-xs text-[#8C857A]">
                    {activeDayStays.length === 0
                      ? "Nothing scheduled"
                      : `${activeDayStays.length} ${activeDayStays.length === 1 ? "stay" : "stays"}`}
                    {turnoverDays.has(activeDay) ? " · same-day turnover" : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDay(null)}
                  className="rounded-lg px-2 py-1 text-sm text-[#6F675C] hover:bg-white"
                >
                  Close
                </button>
              </div>

              <div className="grid gap-2">
                {activeDayStays.map((stay) => {
                  const color = colorFor(stay.propertyId);

                  return (
                    <button
                      key={stay.id}
                      type="button"
                      onClick={() => onOpenStay(stay)}
                      className="flex items-center gap-3 rounded-2xl border border-[#E7E1D6] bg-white px-3 py-3 text-left hover:border-[#D9D0C2]"
                    >
                      <span
                        className="h-10 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: color.solid }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[#171614]">
                          {stay.guestName}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-[#8C857A]">
                          {propertyName(stay.propertyId)} · {kindLabel(stay.kind)} ·{" "}
                          {stay.nights} {stay.nights === 1 ? "night" : "nights"}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {hover && (
        <div
          className="pointer-events-none fixed z-40 w-[248px] rounded-2xl border border-[#E7E1D6] bg-white p-3 shadow-[0_16px_40px_rgba(40,32,18,0.16)]"
          style={{ left: hover.left, top: hover.top }}
        >
          <HoverCard
            stay={hover.stay}
            propertyName={propertyName(hover.stay.propertyId)}
            color={colorFor(hover.stay.propertyId)}
          />
        </div>
      )}
    </section>
  );
}

function StayBar({
  stay,
  color,
  left,
  width,
  top,
  labelInset,
  continuesBefore,
  continuesAfter,
  onOpen,
  onHover,
  onLeave,
}: {
  stay: CalendarStay;
  color: PropertyColor;
  left: number;
  width: number;
  top: number;
  labelInset: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
  onOpen: () => void;
  onHover: (target: HTMLElement) => void;
  onLeave: () => void;
}) {
  const notchIn = stay.turnoverIn && !continuesBefore;
  const notchOut = stay.turnoverOut && !continuesAfter;
  const appearance = stayAppearance(stay, color);

  return (
    <button
      type="button"
      onClick={onOpen}
      onMouseEnter={(event) => onHover(event.currentTarget)}
      onMouseLeave={onLeave}
      onFocus={(event) => onHover(event.currentTarget)}
      onBlur={onLeave}
      className="absolute z-[1] flex items-center gap-1.5 overflow-hidden px-2 text-left text-[12px] font-semibold shadow-[0_1px_2px_rgba(40,32,18,0.08)] transition hover:z-[2] hover:-translate-y-px hover:shadow-[0_6px_16px_rgba(40,32,18,0.12)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A664]"
      style={{
        left,
        width,
        top,
        height: 30,
        ...appearance,
        borderRadius: notchIn || notchOut ? 8 : undefined,
        borderTopLeftRadius: continuesBefore ? 3 : 9,
        borderBottomLeftRadius: continuesBefore ? 3 : 9,
        borderTopRightRadius: continuesAfter ? 3 : 9,
        borderBottomRightRadius: continuesAfter ? 3 : 9,
        clipPath: barClipPath(notchIn, notchOut),
      }}
      aria-label={`${stay.guestName}, ${formatStayDate(stay.checkIn)} to ${formatStayDate(stay.checkOut)}, ${stay.nights} nights, ${kindLabel(stay.kind)}`}
    >
      {width >= 72 && (
        <span
          className="min-w-0 flex-1 truncate"
          style={{ paddingLeft: labelInset }}
        >
          {stay.guestName}
        </span>
      )}
      {width > 120 && (
        <span className="shrink-0 text-[10px] font-medium opacity-80">
          {stay.nights}n
        </span>
      )}
    </button>
  );
}

function StayPill({
  stay,
  color,
  propertyName,
  onOpen,
  onHover,
  onLeave,
}: {
  stay: CalendarStay;
  color: PropertyColor;
  propertyName: string;
  onOpen: () => void;
  onHover: (target: HTMLElement) => void;
  onLeave: () => void;
}) {
  const appearance = stayAppearance(stay, color);

  return (
    <button
      type="button"
      onClick={onOpen}
      onMouseEnter={(event) => onHover(event.currentTarget)}
      onMouseLeave={onLeave}
      className="flex w-full items-center gap-1 rounded-md px-1.5 py-1 text-left text-[11px] font-semibold"
      style={appearance}
      aria-label={`${stay.guestName} at ${propertyName}`}
    >
      {(stay.turnoverIn || stay.turnoverOut) && (
        <Diamond size={9} className="shrink-0" fill="currentColor" />
      )}
      <span className="truncate">{stay.guestName}</span>
    </button>
  );
}

function HoverCard({
  stay,
  propertyName,
  color,
}: {
  stay: CalendarStay;
  propertyName: string;
  color: PropertyColor;
}) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: color.solid }}
        />
        <p className="truncate text-sm font-semibold text-[#171614]">
          {stay.guestName}
        </p>
      </div>
      <p className="mt-1 truncate text-xs text-[#6F675C]">{propertyName}</p>
      <p className="mt-2 text-xs text-[#3C3832]">
        {formatStayDate(stay.checkIn)} – {formatStayDate(stay.checkOut)}
      </p>
      <p className="mt-1 text-xs text-[#6F675C]">
        {stay.nights} {stay.nights === 1 ? "night" : "nights"}
        {stay.amount != null
          ? ` · ₹${Number(stay.amount).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
          : ""}
        {" · "}
        {kindLabel(stay.kind)}
      </p>
      {(stay.turnoverIn || stay.turnoverOut) && (
        <p className="mt-2 text-[11px] font-medium text-[#8C5A0C]">
          Same-day turnover
        </p>
      )}
    </div>
  );
}

function stayAppearance(stay: CalendarStay, color: PropertyColor) {
  if (stay.kind === "blocked") {
    return {
      backgroundColor: "#F4F0E8",
      backgroundImage:
        "repeating-linear-gradient(-45deg, rgba(92, 78, 58, 0.16) 0 5px, transparent 5px 10px)",
      color: "#5C5348",
      border: "1px solid #E4DDD0",
    };
  }

  if (stay.kind === "cancelled") {
    return {
      backgroundColor: "#E6E1D8",
      color: "#3F3B36",
      border: "1px dashed #7A7368",
      textDecoration: "line-through",
    };
  }

  if (stay.kind === "offline") {
    return {
      backgroundColor: color.soft,
      color: color.ink,
      border: `1.5px solid ${color.solid}`,
    };
  }

  return {
    backgroundColor: color.solid,
    color: "#FFFFFF",
    border: `1px solid ${color.solid}`,
  };
}

function SegmentButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-lg px-3 py-1.5 text-sm font-semibold transition",
        active
          ? "bg-white text-[#171614] shadow-sm"
          : "text-[#6F675C] hover:text-[#171614]",
      )}
    >
      {children}
    </button>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#3C3832] hover:bg-[#F7F4EE]"
    >
      {children}
    </button>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium",
        active
          ? "border-[#171614] bg-[#171614] text-white"
          : "border-[#E7E1D6] bg-white text-[#3C3832] hover:border-[#D5CBBA]",
      )}
    >
      {children}
    </button>
  );
}

function LegendSwatch({
  className,
  label,
  striped = false,
}: {
  className?: string;
  label: string;
  striped?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn("h-2.5 w-4 rounded-sm", className)}
        style={
          striped
            ? {
                backgroundColor: "#F4F0E8",
                backgroundImage:
                  "repeating-linear-gradient(-45deg, rgba(92, 78, 58, 0.2) 0 3px, transparent 3px 6px)",
              }
            : undefined
        }
      />
      {label}
    </span>
  );
}
