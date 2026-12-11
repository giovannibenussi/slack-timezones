import { Clipboard, PopToRootType, showHUD } from "@raycast/api";
import { Teammate } from "./team";
import { formatTime, shortZoneName, zoneAbbreviation } from "./time";

export function timesText(
  now: Date,
  youZone: string,
  people: Teammate[],
  hour12: boolean,
  format: Preferences["copyFormat"],
): string {
  const mine = formatTime(now, youZone, hour12);
  const others = otherClocks(now, youZone, people, hour12);
  if (format === "place-only") {
    if (others.length === 0) {
      const place = zoneAbbreviation(now, youZone) ?? shortZoneName(now, youZone);
      return `${mine} ${place}`;
    }
    return others.map((clock) => `${clock.time} ${clock.place}`).join(", ");
  }
  if (format === "your-time") {
    if (others.length === 1) return `${others[0].time} your time`;
    if (others.length > 1) return others.map((clock) => `${clock.time} ${clock.place}`).join(", ");
    return `${mine} your time`;
  }
  if (format === "mine-and-yours") {
    if (others.length === 1) return `${mine} my time (${others[0].time} your time)`;
    if (others.length > 1) {
      return `${mine} my time (${others.map((clock) => `${clock.time} ${clock.place}`).join(", ")})`;
    }
    return `${mine} my time`;
  }
  const place = zoneAbbreviation(now, youZone) ?? shortZoneName(now, youZone);
  if (others.length === 0) return `${mine} ${place}`;
  return `${mine} ${place} (${others.map((clock) => `${clock.time} ${clock.place}`).join(", ")})`;
}

export async function copyAndConfirm(text: string): Promise<void> {
  await Clipboard.copy(text);
  // CopyToClipboard closes Raycast before onCopy can show anything. This action waits until the message is up.
  await showHUD(text ? `Copied ${text}` : "Copied to clipboard", { popToRootType: PopToRootType.Immediate });
}

function otherClocks(
  now: Date,
  youZone: string,
  people: Teammate[],
  hour12: boolean,
): { time: string; place: string }[] {
  const mine = `${formatTime(now, youZone, hour12)} ${zoneAbbreviation(now, youZone) ?? shortZoneName(now, youZone)}`;
  const seen = new Set<string>();
  const clocks: { time: string; place: string }[] = [];
  for (const person of people) {
    const time = formatTime(now, person.timeZone, hour12);
    const place = zoneAbbreviation(now, person.timeZone) ?? shortZoneName(now, person.timeZone);
    const label = `${time} ${place}`;
    if (label === mine || seen.has(label)) continue;
    seen.add(label);
    clocks.push({ time, place });
  }
  return clocks;
}
