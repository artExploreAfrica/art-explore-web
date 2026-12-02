import { apiGet } from "./api";

/**
 * Exhibitions at every published space, or at one when `institutionId` is given.
 *
 * Current ones come first, soonest to finish at the top (a TBD end date counts
 * as not finished), then ended ones, latest first. An ended exhibition needs
 * a poster to be listed: without one there is nothing left to show.
 */
export async function fetchExhibitions(institutionId) {
  const [current, past] = await Promise.all([
    apiGet("/exhibitions", { limit: 100, institutionId }),
    apiGet("/exhibitions", { limit: 100, institutionId, scope: "past" }),
  ]);
  const ended = past.data
    .filter((e) => e.images?.[0])
    .sort((a, b) => b.endDate.localeCompare(a.endDate))
    .map((e) => ({ ...e, ended: true }));
  return [...current.data, ...ended];
}

// Dates are stored as midnight UTC, so they're read back in UTC. The year is
// only spelled out when it isn't the current one.
function formatDay(iso) {
  const d = new Date(iso);
  return d
    .toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      ...(d.getUTCFullYear() !== new Date().getFullYear() && { year: "numeric" }),
      timeZone: "UTC",
    })
    .replaceAll(" ", "\u00a0"); // a date never breaks across lines
}

export function formatRun(start, end) {
  if (!start && !end) return "Dates TBD";
  const from = start ? formatDay(start) : "TBD";
  const to = end ? formatDay(end) : "TBD";
  return from === to ? from : `${from} —\u00a0${to}`;
}
