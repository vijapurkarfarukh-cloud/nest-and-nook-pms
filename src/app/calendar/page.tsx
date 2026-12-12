"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RefreshCw, X } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { propertyColorMap } from "@/lib/propertyColors";
import {
  buildStays,
  formatMoney,
  formatStayDate,
  kindLabel,
  statusLabel,
  type BookingRecord,
  type CalendarStay,
  type ExternalCalendarEvent,
} from "@/lib/calendarStays";
import StayCalendar from "@/components/calendar/StayCalendar";
import EditBookingDialog from "@/components/bookings/EditBookingDialog";

interface CalendarProperty {
  id: string;
  name: string;
  address?: string | null;
  check_in_time?: string | null;
  check_out_time?: string | null;
  created_at?: string | null;
}

async function fetchCalendarData() {
  const [bookingsResult, eventsResult, propertiesResult] = await Promise.all([
    supabase
      .from("bookings")
      .select(`
        *,
        guests (
          full_name,
          phone,
          email
        ),
        property:properties (
          id,
          name,
          address
        )
      `)
      .order("check_in", {
        ascending: true,
      }),
    supabase
      .from("external_calendar_events")
      .select("id, property_id, event_summary, check_in, check_out, status")
      .order("check_in", {
        ascending: true,
      }),
    supabase
      .from("properties")
      .select("id, name, address, check_in_time, check_out_time, created_at")
      .order("created_at", {
        ascending: true,
      }),
  ]);

  if (bookingsResult.error) {
    console.error("Calendar bookings error:", bookingsResult.error);
  }

  if (eventsResult.error) {
    console.error("Calendar availability error:", eventsResult.error);
  }

  if (propertiesResult.error) {
    console.error("Calendar properties error:", propertiesResult.error);
  }

  let notice: string | null = null;

  if (bookingsResult.error || propertiesResult.error) {
    notice = "Some calendar data could not be loaded. Refresh to try again.";
  } else if (eventsResult.error) {
    notice = "Connected availability could not be loaded. PMS bookings are still shown.";
  }

  return {
    bookings: (bookingsResult.data || []) as BookingRecord[],
    externalEvents: (eventsResult.data || []) as ExternalCalendarEvent[],
    properties: (propertiesResult.data || []) as CalendarProperty[],
    notice,
  };
}

export default function CalendarPage() {
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [externalEvents, setExternalEvents] = useState<ExternalCalendarEvent[]>([]);
  const [properties, setProperties] = useState<CalendarProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedPropertyId, setSelectedPropertyId] = useState("all");
  const [selectedStay, setSelectedStay] = useState<CalendarStay | null>(null);
  const [editingBooking, setEditingBooking] = useState<BookingRecord | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  function applyCalendarData(data: Awaited<ReturnType<typeof fetchCalendarData>>) {
    setBookings(data.bookings);
    setExternalEvents(data.externalEvents);
    setProperties(data.properties);
    setNotice(data.notice);
    setLoading(false);
  }

  async function loadCalendar() {
    setLoading(true);
    applyCalendarData(await fetchCalendarData());
  }

  useEffect(() => {
    let cancelled = false;

    void fetchCalendarData().then((data) => {
      if (cancelled) return;
      applyCalendarData(data);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedStay) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedStay(null);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedStay]);

  const colors = useMemo(() => propertyColorMap(properties), [properties]);
  const stays = useMemo(
    () => buildStays(bookings, externalEvents),
    [bookings, externalEvents],
  );

  const scopedPropertyIds = useMemo(() => {
    if (selectedPropertyId === "all") {
      return new Set(properties.map((property) => property.id));
    }

    return new Set([selectedPropertyId]);
  }, [properties, selectedPropertyId]);

  const scopedStays = useMemo(
    () => stays.filter((stay) => scopedPropertyIds.has(stay.propertyId)),
    [scopedPropertyIds, stays],
  );

  const bookingStays = scopedStays.filter((stay) => stay.booking);
  const activeBookings = bookingStays.filter((stay) => stay.kind !== "cancelled");
  const cancelledBookings = bookingStays.filter((stay) => stay.kind === "cancelled");
  const airbnbCount = scopedStays.filter((stay) => stay.kind === "airbnb").length;
  const offlineCount = scopedStays.filter((stay) => stay.kind === "offline").length;
  const blockedCount = scopedStays.filter((stay) => stay.kind === "blocked").length;
  const turnoverCount = scopedStays.filter(
    (stay) => stay.turnoverIn || stay.turnoverOut,
  ).length;

  const selectedProperty = selectedStay
    ? properties.find((property) => property.id === selectedStay.propertyId)
    : undefined;
  const selectedColor = selectedStay
    ? colors.get(selectedStay.propertyId)
    : undefined;

  function openEditBooking() {
    if (!selectedStay?.booking) return;

    setEditingBooking(selectedStay.booking);
    setSelectedStay(null);
    setEditDialogOpen(true);
  }

  return (
    <div className="min-h-screen bg-[#F6F4EF] px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#A88A4A]">
              Nest & Nook
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-[-0.04em] text-[#171614] sm:text-4xl">
              Calendar
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[#6F675C] sm:text-base">
              Every home on one board — Airbnb stays, offline bookings, blocked dates, and same-day turnovers.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadCalendar()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5DED2] bg-white px-4 py-2.5 text-sm font-semibold text-[#173F35] shadow-sm hover:bg-[#F7F4EE] disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            {loading ? "Refreshing" : "Refresh"}
          </button>
        </div>

        {notice && (
          <div className="mb-4 rounded-2xl border border-[#E7D7B0] bg-[#FBF6EA] px-4 py-3 text-sm text-[#6B5424]">
            {notice}
          </div>
        )}

        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Bookings" value={bookingStays.length} hint="In this view" />
          <Stat label="Active" value={activeBookings.length} hint="Not cancelled" />
          <Stat
            label="Airbnb / offline"
            value={`${airbnbCount} / ${offlineCount}`}
            hint={blockedCount === 1 ? "1 blocked range" : `${blockedCount} blocked ranges`}
          />
          <Stat
            label="Turnovers"
            value={turnoverCount}
            hint="Same-day handovers"
          />
        </div>

        <p className="mb-4 text-xs text-[#8C857A]">
          {cancelledBookings.length} cancelled
          {cancelledBookings.length === 1 ? " booking" : " bookings"} in this view.
          {" "}
          {properties.length} {properties.length === 1 ? "home" : "homes"} on the account.
        </p>

        <StayCalendar
          properties={properties}
          stays={stays}
          colors={colors}
          loading={loading}
          selectedPropertyId={selectedPropertyId}
          onPropertyChange={setSelectedPropertyId}
          onOpenStay={setSelectedStay}
        />
      </div>

      {selectedStay && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A1714]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setSelectedStay(null)}
        >
          <div
            className="max-h-[90vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="stay-detail-title"
          >
            <div
              className="h-1.5"
              style={{ backgroundColor: selectedColor?.solid ?? "#C6A664" }}
            />

            <div className="flex items-start justify-between gap-4 px-5 py-5 sm:px-6">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A88A4A]">
                  {kindLabel(selectedStay.kind)}
                </p>
                <h2
                  id="stay-detail-title"
                  className="mt-1 truncate text-2xl font-semibold tracking-[-0.03em] text-[#171614]"
                >
                  {selectedStay.guestName}
                </h2>
                <p className="mt-1 text-sm text-[#6F675C]">
                  {selectedProperty?.name || "Property"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedStay(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#6F675C] hover:bg-[#F4F1EA]"
                aria-label="Close details"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4 px-5 pb-5 sm:px-6">
              {(selectedStay.phone || selectedStay.email) && (
                <div className="rounded-2xl bg-[#F7F4EE] px-4 py-3 text-sm text-[#3C3832]">
                  {selectedStay.phone && <p>{selectedStay.phone}</p>}
                  {selectedStay.email && (
                    <p className={selectedStay.phone ? "mt-1" : ""}>
                      {selectedStay.email}
                    </p>
                  )}
                </div>
              )}

              {selectedProperty?.address && (
                <p className="text-sm text-[#6F675C]">{selectedProperty.address}</p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <DetailCell
                  label="Check in"
                  value={formatStayDate(selectedStay.checkIn)}
                  hint={selectedProperty?.check_in_time || undefined}
                />
                <DetailCell
                  label="Check out"
                  value={formatStayDate(selectedStay.checkOut)}
                  hint={selectedProperty?.check_out_time || undefined}
                />
                <DetailCell
                  label="Nights"
                  value={String(selectedStay.nights)}
                />
                <DetailCell
                  label="Amount"
                  value={formatMoney(selectedStay.amount)}
                />
                <DetailCell
                  label="Guests"
                  value={
                    selectedStay.guestCount == null
                      ? "—"
                      : String(selectedStay.guestCount)
                  }
                />
                <DetailCell
                  label="Status"
                  value={statusLabel(selectedStay.status)}
                />
              </div>

              {(selectedStay.turnoverIn || selectedStay.turnoverOut) && (
                <div className="rounded-2xl border border-[#E7D7B0] bg-[#FBF6EA] px-4 py-3 text-sm text-[#6B5424]">
                  Same-day turnover
                  {selectedStay.turnoverIn && selectedStay.turnoverOut
                    ? ". A guest leaves as this stay starts, and the next guest arrives as it ends."
                    : selectedStay.turnoverIn
                      ? ". A guest checks out the morning this stay begins."
                      : ". The next guest checks in the day this stay ends."}
                </div>
              )}

              {selectedStay.kind === "blocked" && (
                <p className="text-sm text-[#6F675C]">
                  These dates are blocked and are not open for a new stay.
                </p>
              )}

              {selectedStay.kind === "airbnb" && !selectedStay.booking && (
                <p className="text-sm text-[#6F675C]">
                  This Airbnb reservation is on the connected calendar and is not in the bookings list yet.
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-[#EFEAE2] bg-[#FCFAF7] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              {selectedStay.booking ? (
                <Link
                  href={`/bookings/${selectedStay.booking.id}`}
                  className="text-sm font-semibold text-[#6F675C] hover:text-[#171614]"
                >
                  Open booking
                </Link>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedStay(null)}
                  className="rounded-xl border border-[#E7E1D6] bg-white px-4 py-2.5 text-sm font-semibold text-[#3C3832] hover:bg-[#F7F4EE]"
                >
                  Close
                </button>
                {selectedStay.booking && (
                  <button
                    type="button"
                    onClick={openEditBooking}
                    className="rounded-xl bg-[#171614] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2A2825]"
                  >
                    Edit booking
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {editingBooking && (
        <EditBookingDialog
          booking={editingBooking}
          open={editDialogOpen}
          onOpenChange={(open) => {
            setEditDialogOpen(open);

            if (!open) {
              setEditingBooking(null);
            }
          }}
          onUpdated={() => {
            void loadCalendar();
          }}
        />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E7E1D6] bg-white px-4 py-4 shadow-[0_4px_16px_rgba(40,32,18,0.04)]">
      <p className="text-xs font-medium text-[#8C857A]">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#171614] sm:text-3xl">
        {value}
      </p>
      <p className="mt-1 text-[11px] text-[#A39B90]">{hint}</p>
    </div>
  );
}

function DetailCell({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#EFEAE2] px-3 py-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#A39B90]">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-[#171614]">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-[#8C857A]">{hint}</p>}
    </div>
  );
}
