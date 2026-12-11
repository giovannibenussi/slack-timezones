export function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function localHour(date: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hourCycle: "h23",
  })
    .formatToParts(date)
    .find((part) => part.type === "hour");
  return Number(hour?.value ?? 0) % 24;
}

export function formatTime(date: Date, timeZone: string, hour12 = false): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12,
  }).format(date);
}

export function padHour(time: string): string {
  // 1 is narrower than 0, so a blank the width of 0 puts 9:53 past 10:53.
  // A six-per-em space after each 1 makes that digit match 0. A figure space then fills a missing leading digit.
  const match = time.match(/^(\d{1,2})(:.*)$/);
  if (!match) return time;
  const hour = match[1].replaceAll("1", "1\u2006");
  return `${match[1].length === 1 ? "\u2007" : ""}${hour}${match[2]}`;
}

export function zoneAbbreviation(date: Date, timeZone: string): string | undefined {
  const generic = timeZoneName(date, timeZone, "shortGeneric");
  const specific = timeZoneName(date, timeZone, "short");
  if (isAbbreviation(generic)) return generic;
  if (isAbbreviation(specific)) return specific;
  return undefined;
}

export function shortZoneName(date: Date, timeZone: string): string {
  const generic = timeZoneName(date, timeZone, "shortGeneric");
  const specific = timeZoneName(date, timeZone, "short");
  if (isAbbreviation(generic)) return generic;
  if (isAbbreviation(specific)) return specific;
  if (generic && !isOffsetName(generic)) return placeName(generic);
  if (specific && !isOffsetName(specific)) return placeName(specific);
  return placeName(specific ?? generic ?? timeZone);
}

function timeZoneName(date: Date, timeZone: string, name: "short" | "shortGeneric"): string | undefined {
  return new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: name })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;
}

function isAbbreviation(value: string | undefined): value is string {
  return Boolean(value && /^[A-Za-z]{2,5}$/.test(value));
}

function isOffsetName(value: string): boolean {
  return /^(?:GMT|UTC)[+-]/.test(value);
}

function placeName(value: string): string {
  return value.replace(/ Time$/, "");
}

export function gapMinutes(fromZone: string, toZone: string, date: Date): number {
  return zoneOffsetMinutes(toZone, date) - zoneOffsetMinutes(fromZone, date);
}

export function formatGap(minutes: number): string {
  if (minutes === 0) return "same time";
  const ahead = minutes > 0;
  const absolute = Math.abs(minutes);
  const hours = Math.floor(absolute / 60);
  const rest = absolute % 60;
  const clock = [hours ? `${hours}h` : "", rest ? `${rest}m` : ""].filter(Boolean).join(" ");
  return `${clock} ${ahead ? "ahead" : "behind"}`;
}

function zoneOffsetMinutes(timeZone: string, date: Date): number {
  // Wall clock in that zone minus UTC, so daylight saving is included.
  const zoned = new Date(date.toLocaleString("en-US", { timeZone }));
  const utc = new Date(date.toLocaleString("en-US", { timeZone: "UTC" }));
  return Math.round((zoned.getTime() - utc.getTime()) / 60000);
}
