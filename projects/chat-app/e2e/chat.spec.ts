import { expect, test } from "@playwright/test";

test("primary flow: ask a question, watch the reply stream in, clear the chat", async ({ page }) => {
  await page.goto("/");
  const intro = page.getByText("Ask something. The answer streams in as it is written.");
  await expect(intro).toBeVisible();

  await page.getByRole("textbox", { name: "Message" }).fill("hello");
  await page.getByRole("button", { name: "Send" }).click();

  const log = page.getByRole("log", { name: "Conversation" });
  await expect(log).toContainText("hello");
  await expect(log).toContainText('You said: "hello"', { timeout: 15_000 });

  // The reply is finished when Stop turns back into Send.
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();

  await page.getByRole("button", { name: "Clear" }).click();
  await expect(intro).toBeVisible();
});
