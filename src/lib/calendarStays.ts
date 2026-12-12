export type StayKind = "airbnb" | "offline" | "blocked" | "cancelled";

export interface BookingRecord {
  id: string;
  property_id: string;
  check_in: string;
  check_out: string;
  status: string;
  total_amount: number | null;
  guest_count: number | null;
  guests?: {
    full_name?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
  property?: {
    id: string;
    name: string;
    address?: string | null;
  } | null;
}

export interface ExternalCalendarEvent {
  id: string;
  property_id: string;
  event_summary: string | null;
  check_in: string;
  check_out: string;
  status: string;
}

export interface CalendarStay {
  id: string;
  propertyId: string;
  checkIn: string;
  checkOut: string;
  guestName: string;
  nights: number;
  amount: number | null;
  guestCount: number | null;
  status: string;
  kind: StayKind;
  turnoverIn: boolean;
  turnoverOut: boolean;
  phone?: string | null;
  email?: string | null;
  booking: BookingRecord | null;
}

export interface PlacedStay {
  stay: CalendarStay;
  lane: number;
  left: number;
  width: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

const DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})/;

export function dateKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = String(value).match(DATE_PREFIX);
  return match ? match[1] : null;
}

export function parseDateKey(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function toDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function addDays(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

export function diffDays(startKey: string, endKey: string): number {
  const start = parseDateKey(startKey).getTime();
  const end = parseDateKey(endKey).getTime();
  return Math.round((end - start) / 86400000);
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function startOfWeek(anchor: Date): Date {
  const date = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  date.setDate(date.getDate() - date.getDay());
  return date;
}

export function startOfMonth(anchor: Date): Date {
  return new Date(anchor.getFullYear(), anchor.getMonth(), 1);
}

export function endOfMonth(anchor: Date): Date {
  return new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
}

export function eachDate(start: Date, count: number): Date[] {
  return Array.from({ length: count }, (_, index) => addDays(start, index));
}

export function monthCells(anchor: Date): Date[] {
  const cells = eachDate(startOfWeek(startOfMonth(anchor)), 42);
  const lastWeek = cells.slice(35);

  if (lastWeek.every((day) => day.getMonth() !== anchor.getMonth())) {
    return cells.slice(0, 35);
  }

  return cells;
}

export function isBlockedSummary(summary: string | null | undefined): boolean {
  return /not available/i.test(summary || "");
}

export function isAirbnbReservedSummary(summary: string | null | undefined): boolean {
  const value = (summary || "").trim().toLowerCase();
  return value === "reserved" || value.startsWith("reserved ");
}

function rangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA < endB && startB < endA;
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.max(0, diffDays(checkIn, checkOut));
}

export function stayOccupiesDate(stay: CalendarStay, day: string): boolean {
  return stay.checkIn <= day && day < stay.checkOut;
}

export function buildStays(
  bookings: BookingRecord[],
  externalEvents: ExternalCalendarEvent[],
): CalendarStay[] {
  const reserved = externalEvents.filter(
    (event) =>
      event.status === "active" &&
      isAirbnbReservedSummary(event.event_summary),
  );
  const consumedEventIds = new Set<string>();
  const stays: CalendarStay[] = [];

  for (const booking of bookings) {
    const checkIn = dateKey(booking.check_in);
    const checkOut = dateKey(booking.check_out);

    if (!booking.id || !booking.property_id || !checkIn || !checkOut) {
      continue;
    }

    if (checkOut <= checkIn) {
      continue;
    }

    const cancelled = booking.status === "cancelled";
    let kind: StayKind = cancelled ? "cancelled" : "offline";

    if (!cancelled) {
      const overlapping = reserved.filter((event) => {
        const eventIn = dateKey(event.check_in);
        const eventOut = dateKey(event.check_out);

        if (!eventIn || !eventOut || event.property_id !== booking.property_id) {
          return false;
        }

        return rangesOverlap(checkIn, checkOut, eventIn, eventOut);
      });

      if (overlapping.length > 0) {
        kind = "airbnb";
        for (const event of overlapping) {
          consumedEventIds.add(event.id);
        }
      }
    }

    stays.push({
      id: `booking-${booking.id}`,
      propertyId: booking.property_id,
      checkIn,
      checkOut,
      guestName: booking.guests?.full_name?.trim() || "Guest",
      nights: nightsBetween(checkIn, checkOut),
      amount:
        booking.total_amount == null
          ? null
          : Number(booking.total_amount),
      guestCount: booking.guest_count,
      status: booking.status || "confirmed",
      kind,
      turnoverIn: false,
      turnoverOut: false,
      phone: booking.guests?.phone,
      email: booking.guests?.email,
      booking,
    });
  }

  for (const event of externalEvents) {
    if (event.status !== "active" || consumedEventIds.has(event.id)) {
      continue;
    }

    const checkIn = dateKey(event.check_in);
    const checkOut = dateKey(event.check_out);

    if (!event.property_id || !checkIn || !checkOut || checkOut <= checkIn) {
      continue;
    }

    const blocked = isBlockedSummary(event.event_summary);
    const reservedStay = isAirbnbReservedSummary(event.event_summary);

    if (!blocked && !reservedStay) {
      continue;
    }

    stays.push({
      id: `${blocked ? "block" : "airbnb"}-${event.id}`,
      propertyId: event.property_id,
      checkIn,
      checkOut,
      guestName: blocked ? "Blocked" : "Airbnb reservation",
      nights: nightsBetween(checkIn, checkOut),
      amount: null,
      guestCount: null,
      status: blocked ? "blocked" : "confirmed",
      kind: blocked ? "blocked" : "airbnb",
      turnoverIn: false,
      turnoverOut: false,
      booking: null,
    });
  }

  markTurnovers(stays);
  return stays;
}

function markTurnovers(stays: CalendarStay[]) {
  const byProperty = new Map<string, CalendarStay[]>();

  for (const stay of stays) {
    if (stay.kind !== "airbnb" && stay.kind !== "offline") {
      continue;
    }

    const list = byProperty.get(stay.propertyId) ?? [];
    list.push(stay);
    byProperty.set(stay.propertyId, list);
  }

  for (const list of byProperty.values()) {
    list.sort((a, b) => {
      if (a.checkIn !== b.checkIn) {
        return a.checkIn < b.checkIn ? -1 : 1;
      }

      return a.checkOut < b.checkOut ? -1 : a.checkOut > b.checkOut ? 1 : 0;
    });

    for (let index = 0; index < list.length - 1; index += 1) {
      if (list[index].checkOut === list[index + 1].checkIn) {
        list[index].turnoverOut = true;
        list[index + 1].turnoverIn = true;
      }
    }
  }
}

export function placeStays(
  stays: CalendarStay[],
  rangeStart: string,
  rangeEndInclusive: string,
  dayWidth: number,
): { placed: PlacedStay[]; laneCount: number } {
  const rangeEndExclusive = toDateKey(addDays(parseDateKey(rangeEndInclusive), 1));
  const visible = stays
    .filter(
      (stay) =>
        stay.checkIn < rangeEndExclusive && stay.checkOut > rangeStart,
    )
    .sort((a, b) => {
      if (a.checkIn !== b.checkIn) {
        return a.checkIn < b.checkIn ? -1 : 1;
      }

      return a.checkOut < b.checkOut ? -1 : a.checkOut > b.checkOut ? 1 : 0;
    });

  const laneEnds: string[] = [];
  const placed: PlacedStay[] = [];

  for (const stay of visible) {
    const drawStart = stay.checkIn < rangeStart ? rangeStart : stay.checkIn;
    const drawEnd =
      stay.checkOut > rangeEndExclusive ? rangeEndExclusive : stay.checkOut;
    const nights = diffDays(drawStart, drawEnd);

    if (nights <= 0) {
      continue;
    }

    let lane = laneEnds.findIndex((end) => end <= drawStart);

    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(drawEnd);
    } else {
      laneEnds[lane] = drawEnd;
    }

    const offset = diffDays(rangeStart, drawStart);

    placed.push({
      stay,
      lane,
      left: offset * dayWidth + 3,
      width: Math.max(nights * dayWidth - 6, 16),
      continuesBefore: stay.checkIn < rangeStart,
      continuesAfter: stay.checkOut > rangeEndExclusive,
    });
  }

  return {
    placed,
    laneCount: Math.max(laneEnds.length, 1),
  };
}

export function formatStayDate(value: string): string {
  return parseDateKey(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatMoney(amount: number | null): string {
  if (amount == null || Number.isNaN(amount)) {
    return "—";
  }

  return `₹${Number(amount).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;
}

export function statusLabel(status: string): string {
  switch (status) {
    case "confirmed":
      return "Confirmed";
    case "pending":
      return "Pending";
    case "checked_in":
      return "Checked In";
    case "checked_out":
      return "Checked Out";
    case "cancelled":
      return "Cancelled";
    case "blocked":
      return "Blocked";
    default:
      return status || "Unknown";
  }
}

export function kindLabel(kind: StayKind): string {
  switch (kind) {
    case "airbnb":
      return "Airbnb";
    case "offline":
      return "Offline";
    case "blocked":
      return "Blocked";
    case "cancelled":
      return "Cancelled";
  }
}

export function barClipPath(
  turnoverIn: boolean,
  turnoverOut: boolean,
): string | undefined {
  if (turnoverIn && turnoverOut) {
    return "polygon(9px 0, calc(100% - 9px) 0, 100% 50%, calc(100% - 9px) 100%, 9px 100%, 0 50%)";
  }

  if (turnoverOut) {
    return "polygon(0 0, calc(100% - 9px) 0, 100% 50%, calc(100% - 9px) 100%, 0 100%)";
  }

  if (turnoverIn) {
    return "polygon(9px 0, 100% 0, 100% 100%, 9px 100%, 0 50%)";
  }

  return undefined;
}
