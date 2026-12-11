import { showHUD } from "@raycast/api";
import { slack, storedSlackToken } from "./slack-auth";

export default async function ConnectSlack() {
  const existing = await storedSlackToken();
  await slack.authorize();
  await showHUD(existing ? "Slack is already connected" : "Slack connected");
}
