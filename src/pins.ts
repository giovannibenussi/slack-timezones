import { LocalStorage } from "@raycast/api";

const pinsKey = "pinned-members";

export async function readPins(): Promise<string[]> {
  const raw = await LocalStorage.getItem<string>(pinsKey);
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export async function writePins(pins: string[]): Promise<void> {
  await LocalStorage.setItem(pinsKey, JSON.stringify(pins));
}
