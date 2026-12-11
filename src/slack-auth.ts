import { OAuthService } from "@raycast/utils";

export const slack = OAuthService.slack({
  scope: "users:read",
  description: "Connect Slack to see your teammates' local time",
});

export async function storedSlackToken(): Promise<string | undefined> {
  const tokens = await slack.client.getTokens();
  return tokens?.accessToken;
}
