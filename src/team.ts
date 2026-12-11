import { Cache } from "@raycast/api";
import { fetchSlackDirectory, SlackMember } from "./slack";
import { localTimeZone } from "./time";

// Static directory for local layout checks. Flip this off to load Slack.
export const DEBUG = true;

export type Teammate = {
  id: string;
  name: string;
  handle: string;
  timeZone: string;
  avatar?: string;
};

export type TeamSnapshot = {
  you: { name: string; timeZone: string };
  teammates: Teammate[];
  fetchedAt: number;
  stale: boolean;
};

type CachedDirectory = {
  fetchedAt: number;
  selfId?: string;
  teammates: Teammate[];
};

// Cache the IANA zone, not the current offset. This Mac applies daylight saving between Slack refreshes.
const MAX_AGE_MS = 12 * 60 * 60 * 1000;
const cache = new Cache();

export async function loadTeam(token: string, force = false): Promise<TeamSnapshot> {
  const directory = readCache(token);
  const fresh = directory !== undefined && !force && Date.now() - directory.fetchedAt < MAX_AGE_MS;
  if (fresh && directory) return toSnapshot(directory, false);

  try {
    const next = await fetchDirectory(token);
    cache.set(cacheKey(token), JSON.stringify(next));
    return toSnapshot(next, false);
  } catch (error) {
    if (directory && !force) return toSnapshot(directory, true);
    throw error;
  }
}

function toSnapshot(directory: CachedDirectory, stale: boolean): TeamSnapshot {
  const self = directory.teammates.find((person) => person.id === directory.selfId);
  const others = directory.teammates.filter((person) => person.id !== directory.selfId);
  return {
    you: { name: self?.name ?? "You", timeZone: self?.timeZone ?? localTimeZone() },
    teammates: others.length > 0 ? others : self ? [self] : [],
    fetchedAt: directory.fetchedAt,
    stale,
  };
}

async function fetchDirectory(token: string): Promise<CachedDirectory> {
  const { selfId, members } = await fetchSlackDirectory(token);
  return {
    fetchedAt: Date.now(),
    selfId,
    teammates: members.flatMap(toTeammate),
  };
}

function toTeammate(member: SlackMember): Teammate[] {
  if (member.deleted || member.is_bot || member.is_app_user || member.id === "USLACKBOT") return [];
  const timeZone = member.tz?.trim();
  if (!timeZone || !isTimeZone(timeZone)) return [];
  const name =
    member.profile?.display_name?.trim() ||
    member.profile?.real_name?.trim() ||
    member.real_name?.trim() ||
    member.name;
  return [{ id: member.id, name, handle: member.name, timeZone, avatar: avatarUrl(member.profile) }];
}

function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format();
    return true;
  } catch {
    return false;
  }
}

function readCache(token: string): CachedDirectory | undefined {
  try {
    const raw = cache.get(cacheKey(token));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as CachedDirectory;
    if (!Array.isArray(parsed.teammates) || typeof parsed.fetchedAt !== "number") return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

function avatarUrl(profile: SlackMember["profile"]): string | undefined {
  const url = profile?.image_72 || profile?.image_48 || profile?.image_192;
  if (!url?.startsWith("https://")) return undefined;
  return url;
}

function cacheKey(token: string): string {
  return `directory:v2:${token.slice(-8)}`;
}

export function debugSnapshot(): TeamSnapshot {
  return {
    you: { name: "You", timeZone: localTimeZone() },
    teammates: debugTeammates,
    fetchedAt: Date.now(),
    stale: false,
  };
}

const debugTeammates: Teammate[] = [
  person("maya", "Maya Chen", "America/New_York"),
  person("owen", "Owen Brooks", "America/New_York"),
  person("priya", "Priya Shah", "America/New_York"),
  person("liam", "Liam Ortiz", "America/New_York"),
  person("nora", "Nora Diaz", "America/Chicago"),
  person("ethan", "Ethan Walsh", "America/Chicago"),
  person("grace", "Grace Kim", "America/Chicago"),
  person("tim", "Tim Alvarez", "America/Los_Angeles"),
  person("sofia", "Sofia Nguyen", "America/Los_Angeles"),
  person("jonah", "Jonah Reed", "America/Los_Angeles"),
  person("ava", "Ava Brooks", "America/Denver"),
  person("noah", "Noah Patel", "America/Denver"),
  person("mia", "Mia Torres", "America/Denver"),
  person("lucas", "Lucas Nguyen", "America/Denver"),
  person("emma", "Emma Wright", "America/Denver"),
  person("oliver", "Oliver Scott", "America/Denver"),
  person("isla", "Isla Bennett", "America/Denver"),
  person("leo", "Leo Ramirez", "America/Denver"),
  person("chloe", "Chloe Adams", "America/Denver"),
  person("hugo", "Hugo Foster", "America/Denver"),
  person("ana", "Ana Souza", "America/Manaus"),
  person("bruno", "Bruno Lima", "America/Manaus"),
  person("camila", "Camila Rojas", "America/Santiago"),
  person("diego", "Diego Muñoz", "America/Santiago"),
];

function person(id: string, name: string, timeZone: string): Teammate {
  return {
    id,
    name,
    handle: id,
    timeZone,
    avatar: `https://api.dicebear.com/9.x/avataaars/png?seed=${encodeURIComponent(id)}&size=72`,
  };
}
