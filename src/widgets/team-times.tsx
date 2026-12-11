import { Action, ActionPanel, Color, getPreferenceValues, Icon, Image, LaunchType, launchCommand, openExtensionPreferences, showHUD, showToast, Toast, Widget } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { copyAndConfirm, timesText } from "../copy";
import { readPins, writePins } from "../pins";
import { slack, storedSlackToken } from "../slack-auth";
import { DEBUG, debugSnapshot, loadTeam, Teammate, TeamSnapshot } from "../team";
import { formatGap, formatTime, gapMinutes, localHour, localTimeZone, padHour, shortZoneName, zoneAbbreviation } from "../time";
import { filledStar } from "../star";
import { countryFlag } from "../zone-countries";

export default function TeamTimes() {
  const [token, setToken] = useState<string | undefined>(DEBUG ? "debug" : undefined);
  const [snapshot, setSnapshot] = useState<TeamSnapshot | undefined>(DEBUG ? debugSnapshot() : undefined);
  const [error, setError] = useState<string>();
  const [isLoading, setIsLoading] = useState(!DEBUG);
  const [now, setNow] = useState(() => new Date());
  const [pins, setPins] = useState<string[]>([]);
  const loadedToken = useRef<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    async function syncPins() {
      const next = await readPins();
      if (!cancelled) setPins(next);
    }
    void syncPins();
    const id = setInterval(() => void syncPins(), 2000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (DEBUG) return;
    let cancelled = false;
    let generation = 0;

    async function sync() {
      const id = ++generation;
      try {
        const access = await storedSlackToken();
        if (cancelled || id !== generation) return;
        if (!access) {
          loadedToken.current = undefined;
          setToken(undefined);
          setSnapshot(undefined);
          setError(undefined);
          return;
        }
        setToken(access);
        if (loadedToken.current === access) return;
        const next = await loadTeam(access);
        if (cancelled || id !== generation) return;
        loadedToken.current = access;
        setSnapshot(next);
        setError(undefined);
      } catch (caught: unknown) {
        if (cancelled || id !== generation) return;
        setError(caught instanceof Error ? caught.message : "Could not load teammates");
      } finally {
        if (!cancelled && id === generation) setIsLoading(false);
      }
    }

    void sync();
    const id = setInterval(() => void sync(), 2000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const next = new Date();
      setNow(next);
      id = setTimeout(tick, msUntilNextMinute(next));
    };
    id = setTimeout(tick, msUntilNextMinute());
    return () => clearTimeout(id);
  }, []);

  async function connect(): Promise<void> {
    if (DEBUG) return reload();
    setIsLoading(true);
    try {
      const access = await slack.authorize();
      loadedToken.current = access;
      setToken(access);
      const next = await loadTeam(access, true);
      setSnapshot(next);
      setError(undefined);
      setNow(new Date());
      await showHUD(next.teammates.length > 0 ? "Slack connected" : "Slack connected. No teammates with a timezone");
    } catch (caught: unknown) {
      const message = caught instanceof Error ? caught.message : "Could not connect Slack";
      if (snapshot) {
        await showToast({ style: Toast.Style.Failure, title: "Could not connect Slack", message });
      } else {
        setError(message);
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function reload(): Promise<void> {
    if (DEBUG) {
      setSnapshot(debugSnapshot());
      setNow(new Date());
      await showHUD("Sample teammates");
      return;
    }
    if (!token) return connect();
    setIsLoading(true);
    try {
      const next = await loadTeam(token, true);
      setSnapshot(next);
      setError(undefined);
      setNow(new Date());
      const count = next.teammates.length;
      await showHUD(count === 0 ? "Synced. No teammates with a timezone" : `Synced ${count} teammates`);
    } catch (caught: unknown) {
      const message = caught instanceof Error ? caught.message : "Could not load teammates";
      if (snapshot) {
        await showHUD(`Couldn't sync. ${message}`);
      } else {
        setError(message);
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function togglePin(id: string) {
    const next = pins.includes(id) ? pins.filter((pin) => pin !== id) : [id, ...pins];
    setPins(next);
    await writePins(next);
  }

  const { copyFormat, showFlag, showNames, showSunAndMoon, showTimeZone, use12HourClock } =
    getPreferenceValues<Preferences>();
  const youZone = snapshot?.you.timeZone ?? localTimeZone();
  const ranked = snapshot ? byGap(snapshot.teammates, youZone, now) : [];
  const pinnedPeople = pins.flatMap((id) => {
    const person = ranked.find((member) => member.id === id);
    return person ? [person] : [];
  });
  const rest = ranked.filter((person) => !pinnedPeople.some((pinned) => pinned.id === person.id));
  const unpinned = DEBUG ? rest : rest.slice(0, Math.max(0, 12 - pinnedPeople.length));
  const people = [...pinnedPeople, ...unpinned];
  const pinnedGroups = groupByTime(byGap(pinnedPeople, youZone, now), now, use12HourClock).slice(0, 12);
  const groups = groupByTime(unpinned, now, use12HourClock).slice(0, 12 - pinnedGroups.length);
  const listed = people.length > 0;
  const empty = emptyState(error, Boolean(token));

  if (!isLoading && !token) {
    return (
      <Widget.Status
        isLoading={false}
        title="Sign in to Slack"
        subtitle={error ?? "Press Enter"}
        actions={
          <ActionPanel>
            <Action title="Sign in to Slack" icon={Icon.Person} onAction={() => connect()} />
          </ActionPanel>
        }
      />
    );
  }

  return (
    <Widget.List
      isLoading={isLoading && people.length === 0}
      layout={Widget.List.Layout.Rows}
      actions={
        <ActionPanel>
          {!token ? (
            <Action title="Connect Slack" icon={Icon.Person} onAction={() => connect()} />
          ) : listed && snapshot && youZone ? (
            <Action
              title="Copy Times"
              icon={Icon.Clipboard}
              onAction={() => copyAndConfirm(timesText(now, youZone, people, use12HourClock, copyFormat))}
            />
          ) : (
            <Action title="Sync" icon={Icon.ArrowClockwise} onAction={() => reload()} />
          )}
          {token && listed ? <Action title="Sync" icon={Icon.ArrowClockwise} onAction={() => reload()} /> : null}
          {token ? (
            <Action
              title="Pin Members"
              icon={filledStar}
              onAction={() => launchCommand({ name: "pin-members", type: LaunchType.UserInitiated })}
            />
          ) : null}
          {listed ? (
            <Action title="Open Preferences" icon={Icon.Gear} onAction={() => openExtensionPreferences()} />
          ) : null}
        </ActionPanel>
      }
    >
      <Widget.EmptyState title={empty.title} subtitle={empty.subtitle} />
      {[...pinnedGroups.map((group) => ({ group, pinned: true })), ...groups.map((group) => ({ group, pinned: false }))].map(
        ({ group, pinned }) => {
          const person = group.people[0];
          const moment = dayMoment(localHour(now, person.timeZone));
          const zone = shortZoneName(now, person.timeZone);
          const gap = formatGap(gapMinutes(youZone, person.timeZone, now));
          const shownCount = group.people.length > avatarLimit ? avatarLimit - 1 : group.people.length;
          const shown = group.people.slice(0, shownCount);
          const extra = group.people.length - shown.length;
          const flags = showFlag ? flagsFor(group.people) : [];
          const abbreviation = showTimeZone ? abbreviationFor(group.people, now) : undefined;
          const trailing = [abbreviation, extra > 0 ? `+${extra}` : undefined].filter(Boolean).join(" ");
          const id = `${pinned ? "pin" : "group"}-${group.people.map((member) => member.id).join("-")}`;
          return (
            <Widget.List.Item
              key={id}
              id={id}
              title={padHour(group.time)}
              subtitle={showNames ? groupLabel(group.people) : undefined}
              icon={
                showSunAndMoon
                  ? {
                      value: { source: moment.icon, tintColor: moment.color },
                      tooltip: `${moment.label} · ${gap} · ${zone}`,
                    }
                  : undefined
              }
              accessories={[
                ...shown.map((member) => ({
                  icon: face(member, moment),
                  tooltip: member.name,
                })),
                ...flags.map((flag) => ({ icon: flag.emoji, tooltip: flag.label })),
                ...(trailing
                  ? [
                      {
                        text: trailing,
                        tooltip:
                          extra > 0
                            ? group.people
                                .slice(shownCount)
                                .map((member) => member.name)
                                .join(", ")
                            : abbreviation,
                      },
                    ]
                  : []),
                ...(pinned ? [{ icon: filledStar, tooltip: "Pinned" }] : []),
              ]}
              actions={
                <ActionPanel>
                  <Action
                    title="Copy Time"
                    icon={Icon.Clipboard}
                    onAction={() =>
                      copyAndConfirm(timesText(now, youZone, group.people, use12HourClock, copyFormat))
                    }
                  />
                  {group.people.length === 1 ? (
                    <Action
                      title={`${pinned ? "Unpin" : "Pin"} ${group.people[0].name}`}
                      icon={filledStar}
                      onAction={() => togglePin(group.people[0].id)}
                    />
                  ) : (
                    <ActionPanel.Submenu title={pinned ? "Unpin" : "Pin"} icon={filledStar}>
                      {group.people.map((member) => (
                        <Action key={member.id} title={member.name} onAction={() => togglePin(member.id)} />
                      ))}
                    </ActionPanel.Submenu>
                  )}
                </ActionPanel>
              }
            />
          );
        },
      )}
    </Widget.List>
  );
}

const avatarLimit = 3;

function dayMoment(hour: number): { label: string; color: Color; icon: Icon } {
  if (hour < 6) return { label: "Asleep", color: Color.Purple, icon: Icon.Moon };
  if (hour < 9) return { label: "Early", color: Color.Orange, icon: Icon.Sunrise };
  if (hour < 12) return { label: "Morning", color: Color.Yellow, icon: Icon.Sun };
  if (hour < 17) return { label: "Afternoon", color: Color.Yellow, icon: Icon.Sun };
  if (hour < 21) return { label: "Evening", color: Color.Blue, icon: Icon.Cloud };
  return { label: "Night", color: Color.Purple, icon: Icon.Moon };
}

function face(person: Teammate, moment: { icon: Icon; color: Color }): Image.ImageLike {
  if (person.avatar) return { source: person.avatar, mask: Image.Mask.Circle, fallback: moment.icon };
  return { source: moment.icon, tintColor: moment.color };
}

function groupByTime(people: Teammate[], now: Date, hour12: boolean): { time: string; people: Teammate[] }[] {
  const groups: { time: string; people: Teammate[] }[] = [];
  for (const person of people) {
    const time = formatTime(now, person.timeZone, hour12);
    const last = groups[groups.length - 1];
    if (last?.time === time) last.people.push(person);
    else groups.push({ time, people: [person] });
  }
  return groups;
}

function flagsFor(people: Teammate[]): { emoji: string; label: string }[] {
  const seen = new Set<string>();
  const flags: { emoji: string; label: string }[] = [];
  for (const person of people) {
    const emoji = countryFlag(person.timeZone);
    if (!emoji || seen.has(emoji)) continue;
    seen.add(emoji);
    const city = person.timeZone.split("/").at(-1)?.replaceAll("_", " ") ?? person.timeZone;
    flags.push({ emoji, label: city });
  }
  return flags;
}

function abbreviationFor(people: Teammate[], now: Date): string | undefined {
  const labels = [
    ...new Set(people.map((person) => zoneAbbreviation(now, person.timeZone)).filter((label) => label !== undefined)),
  ];
  return labels.length > 0 ? labels.join(" ") : undefined;
}

function groupLabel(people: Teammate[]): string {
  if (people.length === 1) return people[0].name;
  if (people.length <= 3) return people.map((person) => firstName(person.name)).join(", ");
  return firstName(people[0].name);
}

function firstName(name: string): string {
  return name.split(/\s+/)[0] || name;
}

function byGap(people: Teammate[], youZone: string, now: Date): Teammate[] {
  return [...people].sort((a, b) => gapMinutes(youZone, a.timeZone, now) - gapMinutes(youZone, b.timeZone, now));
}

function emptyState(error: string | undefined, connected: boolean): { title: string; subtitle: string } {
  if (!connected && !error) {
    return { title: "Slack not connected", subtitle: "Run Connect Slack" };
  }
  if (error) return { title: "Couldn't load teammates", subtitle: error };
  if (connected) {
    return { title: "Slack connected", subtitle: "No teammates with a timezone. Press Enter to refresh." };
  }
  return { title: "Slack not connected", subtitle: "Run Connect Slack" };
}

function msUntilNextMinute(now = new Date()): number {
  return 60_000 - (now.getTime() % 60_000);
}
