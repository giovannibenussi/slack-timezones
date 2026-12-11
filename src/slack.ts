export type SlackMember = {
  id: string;
  name: string;
  real_name?: string;
  deleted?: boolean;
  is_bot?: boolean;
  is_app_user?: boolean;
  tz?: string;
  profile?: {
    display_name?: string;
    real_name?: string;
    image_48?: string;
    image_72?: string;
    image_192?: string;
  };
};

type SlackPage = {
  members: SlackMember[];
  response_metadata?: { next_cursor?: string };
};

type SlackAuth = {
  user_id?: string;
};

export async function fetchSlackDirectory(token: string): Promise<{ selfId?: string; members: SlackMember[] }> {
  const auth = await slackGet<SlackAuth>(token, "auth.test");
  const members: SlackMember[] = [];
  const seenCursors = new Set<string>();
  let cursor = "";

  for (;;) {
    const params: Record<string, string> = { limit: "200" };
    if (cursor) params.cursor = cursor;
    const page = await slackGet<SlackPage>(token, "users.list", params);
    members.push(...(page.members ?? []));
    const next = page.response_metadata?.next_cursor?.trim() ?? "";
    if (!next || seenCursors.has(next)) break;
    seenCursors.add(next);
    cursor = next;
  }

  return { selfId: auth.user_id, members };
}

async function slackGet<T>(token: string, method: string, params: Record<string, string> = {}): Promise<T> {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params),
  });

  if (response.status === 429) {
    throw new Error("Slack rate limit reached. Try again in a minute.");
  }

  const data = (await response.json()) as T & { ok: boolean; error?: string };
  if (!data.ok) throw new Error(slackError(data.error));
  return data;
}

function slackError(code: string | undefined): string {
  switch (code) {
    case "invalid_auth":
    case "not_authed":
    case "token_revoked":
    case "account_inactive":
      return "Slack rejected the token. Update it in extension preferences.";
    case "missing_scope":
      return "The Slack token needs the users:read scope.";
    default:
      return `Slack request failed (${code ?? "unknown"}).`;
  }
}
