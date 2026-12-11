import { Action, ActionPanel, Icon, Image, List, showToast, Toast } from "@raycast/api";
import { filledStar } from "./star";
import { useEffect, useState } from "react";
import { readPins, writePins } from "./pins";
import { slack, storedSlackToken } from "./slack-auth";
import { DEBUG, debugSnapshot, loadTeam, Teammate } from "./team";
import { shortZoneName } from "./time";

export default function PinMembers() {
  const [people, setPeople] = useState<Teammate[]>([]);
  const [pins, setPins] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);

  async function reload() {
    setIsLoading(true);
    try {
      const [nextPins, snapshot] = await Promise.all([readPins(), directory()]);
      setPins(nextPins);
      setPeople([...snapshot.teammates].sort((a, b) => a.name.localeCompare(b.name)));
      setError(undefined);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Could not load teammates");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  async function toggle(id: string) {
    const next = pins.includes(id) ? pins.filter((pin) => pin !== id) : [id, ...pins];
    setPins(next);
    await writePins(next);
  }

  async function connect() {
    try {
      await slack.authorize();
      await reload();
    } catch (caught: unknown) {
      const message = caught instanceof Error ? caught.message : "Could not connect Slack";
      await showToast({ style: Toast.Style.Failure, title: "Could not connect Slack", message });
    }
  }

  const pinned = new Set(pins);

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search people">
      {error ? (
        <List.EmptyView
          title="Slack not connected"
          description={error}
          actions={
            <ActionPanel>
              <Action title="Sign in to Slack" icon={Icon.Person} onAction={() => connect()} />
            </ActionPanel>
          }
        />
      ) : (
        <List.EmptyView title="No teammates" description="No one with a timezone yet." />
      )}
      {people.map((person) => {
        const on = pinned.has(person.id);
        return (
          <List.Item
            key={person.id}
            title={person.name}
            subtitle={shortZoneName(new Date(), person.timeZone)}
            keywords={[person.handle]}
            icon={person.avatar ? { source: person.avatar, mask: Image.Mask.Circle } : Icon.Person}
            accessories={[{ icon: on ? filledStar : Icon.Circle }]}
            actions={
              <ActionPanel>
                <Action title={on ? "Unpin" : "Pin"} icon={filledStar} onAction={() => toggle(person.id)} />
              </ActionPanel>
            }
          />
        );
      })}
    </List>
  );
}

async function directory() {
  if (DEBUG) return debugSnapshot();
  const token = await storedSlackToken();
  if (!token) throw new Error("Sign in to Slack first");
  return loadTeam(token);
}
