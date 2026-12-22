// @vitest-environment node
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { webhookAdapter } from "../webhook";
import { ChannelCreateSchema } from "../../schemas";

const slack = "https://hooks.slack.com/services/T123/B123/example-secret";
const discord = "https://discord.com/api/webhooks/123/example-secret";
const post = vi.fn();
beforeEach(() => {
  post.mockReset();
  vi.stubGlobal("fetch", post);
});
afterEach(() => vi.unstubAllGlobals());
it("constrains destinations on creation and when reading stored credentials", async () => {
  for (const webhookUrl of [
    slack + "?foo=1",
    "https://other.com/services/T/B/S",
    discord,
    slack.replace("https", "http"),
    "https://hooks.slack.com.example.com/services/T/B/S",
  ]) {
    expect(
      ChannelCreateSchema.safeParse({
        adapter_type: "slack",
        name: "Demo",
        webhook_url: webhookUrl,
      }).success,
    ).toBe(false);
    await expect(
      webhookAdapter("slack").test({ webhookUrl }),
    ).rejects.toMatchObject({ code: "invalid_webhook" });
  }
  expect(post).not.toHaveBeenCalled();
});
it("uses provider-specific payloads and never follows redirects", async () => {
  post.mockResolvedValue(new Response(null, { status: 204 }));
  const message = { title: "<@here>", body: "A & B" };
  await webhookAdapter("slack").send({ webhookUrl: slack }, message);
  await webhookAdapter("discord").send({ webhookUrl: discord }, message);
  expect(post.mock.calls[0][1].redirect).toBe("error");
  expect(JSON.parse(post.mock.calls[0][1].body).text).toBe(
    "&lt;@here&gt;\n\nA &amp; B",
  );
  expect(JSON.parse(post.mock.calls[1][1].body).allowed_mentions).toEqual({
    parse: [],
  });
});
it("classifies provider failures without returning credentials", async () => {
  post
    .mockResolvedValueOnce(
      new Response(slack, { status: 429, headers: { "Retry-After": "60" } }),
    )
    .mockResolvedValueOnce(new Response(slack, { status: 403 }))
    .mockRejectedValueOnce(new Error(slack));
  const send = () => webhookAdapter("slack").test({ webhookUrl: slack });
  await expect(send()).rejects.toMatchObject({
    retryable: true,
    retryAfterSeconds: 60,
    message: "Slack rejected the message (HTTP 429)",
  });
  await expect(send()).rejects.toMatchObject({ retryable: false });
  await expect(send()).rejects.toMatchObject({
    retryable: true,
    message: "Could not reach Slack",
  });
});
