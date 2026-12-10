import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const password = "M5-e2e-safe-password-2026";

function syntheticEmail(): string {
  return `m5-e2e-${randomUUID()}@taskflow.test`;
}

async function registerAccount(page: Page, email: string): Promise<void> {
  await page.goto("/register");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Good to see you");
}

async function createTask(page: Page, title: string, dueDate?: string): Promise<void> {
  await page.getByRole("button", { name: /New task/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Description").fill("Synthetic task for browser verification.");
  await dialog.getByLabel("Status").selectOption("TODO");
  await dialog.getByLabel("Priority").selectOption("HIGH");
  if (dueDate) {
    await dialog.getByLabel("Due date and time").fill(dueDate);
  }
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
}

async function expectDashboardCounts(
  page: Page,
  expected: [string, string, string, string],
): Promise<void> {
  const counts = page
    .getByRole("region", { name: "Task overview" })
    .getByRole("article")
    .locator("strong");
  await expect(counts).toHaveText(expected);
}

test("registers, manages, filters, and deletes an owned task", async ({ page }) => {
  const email = syntheticEmail();
  await page.goto("/app/tasks");
  await expect(
    page.getByRole("heading", { name: "Sign in to your workspace" }),
  ).toBeVisible();
  await registerAccount(page, email);
  await expectDashboardCounts(page, ["0", "0", "0", "0"]);

  const newTaskButton = page.getByRole("button", { name: /New task/ });
  await newTaskButton.click();
  const createDialog = page.getByRole("dialog");
  await expect(createDialog).toBeVisible();
  await expect
    .poll(() =>
      createDialog.evaluate((element) => element.contains(document.activeElement)),
    )
    .toBe(true);
  await page.keyboard.press("Escape");
  await expect(createDialog).toBeHidden();
  await expect(newTaskButton).toBeFocused();

  await page.goto("/login");
  await expect(page).toHaveURL(/\/app$/);

  await createTask(page, "Review quarterly roadmap", "2026-12-10T12:30");
  await expectDashboardCounts(page, ["1", "1", "0", "0"]);

  await page.getByRole("link", { name: "Review quarterly roadmap" }).click();
  await expect(
    page.getByRole("heading", { name: "Review quarterly roadmap" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByLabel("Due date and time")).not.toHaveValue("");
  await page.getByLabel("Title").fill("Finalize quarterly roadmap");
  await page.getByLabel("Status").selectOption("IN_PROGRESS");
  await page.getByLabel("Priority").selectOption("MEDIUM");
  await page.getByLabel("Due date and time").fill("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("heading", { name: "Finalize quarterly roadmap" }),
  ).toBeVisible();
  await expect(page.getByText("In progress")).toBeVisible();
  await expect(page.getByText("No due date")).toBeVisible();

  await page.goto("/app");
  await expectDashboardCounts(page, ["1", "0", "1", "0"]);

  await page.goto("/app/tasks");
  const search = page.getByRole("searchbox", { name: "Search tasks" });
  await search.fill("quarterly roadmap");
  await expect(
    page.getByRole("link", { name: "Finalize quarterly roadmap" }),
  ).toBeVisible();
  await page.getByLabel("Status").selectOption("IN_PROGRESS");
  await expect(
    page.getByRole("link", { name: "Finalize quarterly roadmap" }),
  ).toBeVisible();
  await page.getByLabel("Status").selectOption("");
  await search.fill("");
  await expect(
    page.getByRole("link", { name: "Finalize quarterly roadmap" }),
  ).toBeVisible();

  await mkdir(resolve(process.cwd(), ".artifacts", "milestone5"), {
    recursive: true,
  });
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({
      path: resolve(process.cwd(), ".artifacts", "milestone5", `task-list-${width}.png`),
      fullPage: true,
    });
    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(documentWidth, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(width);
  }

  await page.setViewportSize({ width: 375, height: 900 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
  await page.getByRole("link", { name: "My tasks" }).click();
  await expect(page.getByRole("button", { name: "Open navigation" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole("button", { name: "Delete Finalize quarterly roadmap" }).click();
  await page.getByRole("button", { name: "Delete task" }).click();
  await expect(
    page.getByRole("heading", { name: "Your task list is ready" }),
  ).toBeVisible();
  await page.goto("/app");
  await expectDashboardCounts(page, ["0", "0", "0", "0"]);
  await expect(
    page.getByRole("heading", { name: "A little space for what’s next" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sign in to your workspace" }),
  ).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Good to see you");
});

test("isolates task data and coordinates refresh across restored tabs", async ({
  browser,
}) => {
  const ownerContext = await browser.newContext();
  const otherContext = await browser.newContext();
  const restoredContext = await browser.newContext();
  try {
    const ownerPage = await ownerContext.newPage();
    await registerAccount(ownerPage, syntheticEmail());
    await createTask(ownerPage, "Private owner task");

    const otherPage = await otherContext.newPage();
    await registerAccount(otherPage, syntheticEmail());
    await otherPage.goto("/app/tasks");
    await expect(
      otherPage.getByRole("heading", { name: "Your task list is ready" }),
    ).toBeVisible();
    await expect(otherPage.getByRole("link", { name: "Private owner task" })).toHaveCount(
      0,
    );

    await restoredContext.addCookies(await otherContext.cookies());
    const firstTab = await restoredContext.newPage();
    const secondTab = await restoredContext.newPage();
    let refreshRequests = 0;
    for (const tab of [firstTab, secondTab]) {
      tab.on("request", (request) => {
        if (request.url().endsWith("/api/v1/auth/refresh")) {
          refreshRequests += 1;
        }
      });
    }
    await Promise.all([firstTab.goto("/app"), secondTab.goto("/app")]);
    await Promise.all(
      [firstTab, secondTab].map((tab) =>
        expect(tab.getByRole("heading", { level: 1 })).toContainText("Good to see you"),
      ),
    );
    await expect.poll(() => refreshRequests).toBe(1);
  } finally {
    await ownerContext.close();
    await otherContext.close();
    await restoredContext.close();
  }
});

test("checks accessibility on guest, authenticated, dialog, and mobile views", async ({
  page,
}) => {
  const violations: string[] = [];
  const scan = async (view: string, include?: string) => {
    const builder = new AxeBuilder({ page }).withTags([
      "wcag2a",
      "wcag2aa",
      "wcag21a",
      "wcag21aa",
      "best-practice",
    ]);
    if (include) {
      builder.include(include);
    }
    const result = await builder.analyze();
    violations.push(
      ...result.violations.map(
        (violation) =>
          `${view}: ${violation.id} (${violation.impact ?? "unknown"}) - ${violation.help}; ${violation.nodes
            .map((node) => `${node.target.join(", ")}: ${node.failureSummary ?? ""}`)
            .join(" | ")}`,
      ),
    );
  };

  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Sign in to your workspace" }),
  ).toBeVisible();
  await scan("login");

  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await scan("registration");

  await registerAccount(page, syntheticEmail());
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Good to see you");
  await scan("dashboard");

  await page.goto("/app/tasks");
  await expect(
    page.getByRole("heading", { name: "Your task list is ready" }),
  ).toBeVisible();
  await scan("task list");

  await page.getByRole("button", { name: /New task/ }).click();
  const dialog = page.getByRole("dialog", { name: "Create a task" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS("opacity", "1");
  await scan("task creation dialog", '[role="dialog"]');
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 375, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
  await scan("mobile navigation");

  expect(violations, "axe-core violations by view").toEqual([]);
});

test("captures sanitized portfolio screenshots", async ({ page }) => {
  const screenshotDirectory = resolve(process.cwd(), ".artifacts", "portfolio");
  await mkdir(screenshotDirectory, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Sign in to your workspace" }),
  ).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, "login.png"),
    fullPage: true,
  });

  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, "registration.png"),
    fullPage: true,
  });

  await registerAccount(
    page,
    `m5-e2e-portfolio-${randomUUID().slice(0, 6)}@taskflow.test`,
  );
  await page.goto("/app/tasks");
  await expect(
    page.getByRole("heading", { name: "Your task list is ready" }),
  ).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, "tasks-empty.png"),
    fullPage: true,
  });

  await page.getByRole("button", { name: /New task/ }).click();
  const createDialog = page.getByRole("dialog");
  await expect(createDialog).toBeVisible();
  await expect(createDialog).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: resolve(screenshotDirectory, "task-create.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");

  const taskTitle = "Prepare quarterly product launch";
  await createTask(page, taskTitle, "2026-12-10T12:30");
  await page.goto("/app");
  await expectDashboardCounts(page, ["1", "1", "0", "0"]);
  await page.screenshot({
    path: resolve(screenshotDirectory, "dashboard-desktop.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/app");
  await expectDashboardCounts(page, ["1", "1", "0", "0"]);
  await page.screenshot({
    path: resolve(screenshotDirectory, "dashboard-mobile.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/app/tasks");
  await page.getByRole("link", { name: taskTitle }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  const editDialog = page.getByRole("dialog");
  await expect(editDialog).toBeVisible();
  await expect(editDialog).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: resolve(screenshotDirectory, "task-edit.png"),
    fullPage: true,
  });
});
