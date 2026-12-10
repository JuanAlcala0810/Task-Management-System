import { randomUUID } from "node:crypto";
import {
  taskListResponseSchema,
  taskResponseSchema,
  type TaskResponse,
} from "@task-management/contracts";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { env } from "../../config/env.js";
import { prisma } from "../../database/prisma.js";
import { app } from "../../app.js";

const emailPrefix = `milestone4-${randomUUID()}-`;
const validPassword = "correct horse battery staple for task tests";

async function createUser() {
  const email = `${emailPrefix}${randomUUID()}@example.test`;
  const agent = request.agent(app);
  const csrfResponse = await agent.get("/api/v1/auth/csrf").set("Origin", env.WEB_ORIGIN);
  const csrfToken = csrfResponse.body.csrfToken as string;
  const registration = await agent
    .post("/api/v1/auth/register")
    .set("Origin", env.WEB_ORIGIN)
    .set("X-CSRF-Token", csrfToken)
    .send({ email, password: validPassword });

  expect(registration.status).toBe(201);
  return {
    email,
    accessToken: registration.body.accessToken as string,
  };
}

function tasksFor(accessToken: string) {
  const withAuthorization = (test: request.Test) =>
    test.set("Authorization", `Bearer ${accessToken}`);

  return {
    get: (path: string) => withAuthorization(request(app).get(path)),
    post: (path: string) => withAuthorization(request(app).post(path)),
    patch: (path: string) => withAuthorization(request(app).patch(path)),
    delete: (path: string) => withAuthorization(request(app).delete(path)),
  };
}

async function createOwnedTask(
  accessToken: string,
  fields: Record<string, unknown> = {},
): Promise<TaskResponse> {
  const response = await tasksFor(accessToken)
    .post("/api/v1/tasks")
    .send({ title: "Test task", ...fields });
  expect(response.status).toBe(201);
  return taskResponseSchema.parse(response.body);
}

afterAll(async () => {
  await prisma.user.deleteMany({
    where: { email: { startsWith: emailPrefix } },
  });
  await prisma.$disconnect();
});

describe("task management API with isolated PostgreSQL", () => {
  it("requires a Bearer access token for every endpoint and never caches task responses", async () => {
    const id = randomUUID();
    const invalidAuthorization = { Authorization: "Bearer invalid-token" };
    const responses = await Promise.all([
      request(app).get("/api/v1/tasks"),
      request(app).post("/api/v1/tasks").send({ title: "Task" }),
      request(app).get(`/api/v1/tasks/${id}`),
      request(app).patch(`/api/v1/tasks/${id}`).send({ title: "Updated" }),
      request(app).delete(`/api/v1/tasks/${id}`),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([401, 401, 401, 401, 401]);
    const invalidToken = await request(app)
      .get("/api/v1/tasks")
      .set(invalidAuthorization);
    const cookieOnly = await request(app)
      .get("/api/v1/tasks")
      .set("Cookie", "refresh_token=not-an-access-token");
    const preflight = await request(app)
      .options("/api/v1/tasks")
      .set("Origin", env.WEB_ORIGIN)
      .set("Access-Control-Request-Method", "PATCH");
    expect(invalidToken.status).toBe(401);
    expect(cookieOnly.status).toBe(401);
    expect(preflight.status).toBe(204);
    expect(preflight.headers["access-control-allow-methods"]).toContain("PATCH");
    expect(preflight.headers["access-control-allow-methods"]).toContain("DELETE");

    const user = await createUser();
    const authenticated = await tasksFor(user.accessToken).get("/api/v1/tasks");
    expect(authenticated.status).toBe(200);
    expect(authenticated.headers["cache-control"]).toBe("no-store");
    expect(authenticated.headers.pragma).toBe("no-cache");
  });

  it("creates, retrieves, partially updates, clears nullable fields, and deletes owned tasks", async () => {
    const user = await createUser();
    const created = await createOwnedTask(user.accessToken, {
      title: "  Prepare release  ",
      description: "Release checklist",
      dueDate: "2026-12-08T12:30:00+02:00",
    });

    expect(created).toMatchObject({
      title: "Prepare release",
      description: "Release checklist",
      status: "TODO",
      priority: "MEDIUM",
      dueDate: "2026-12-08T10:30:00.000Z",
    });
    expect(created).not.toHaveProperty("ownerId");

    const retrieved = await tasksFor(user.accessToken).get(`/api/v1/tasks/${created.id}`);
    expect(retrieved.status).toBe(200);
    expect(taskResponseSchema.parse(retrieved.body)).toEqual(created);

    const updated = await tasksFor(user.accessToken)
      .patch(`/api/v1/tasks/${created.id}`)
      .send({
        title: "Release preparation",
        status: "IN_PROGRESS",
        priority: "HIGH",
        description: null,
        dueDate: null,
      });
    expect(updated.status).toBe(200);
    expect(taskResponseSchema.parse(updated.body)).toMatchObject({
      id: created.id,
      title: "Release preparation",
      description: null,
      status: "IN_PROGRESS",
      priority: "HIGH",
      dueDate: null,
    });

    const emptyPatch = await tasksFor(user.accessToken)
      .patch(`/api/v1/tasks/${created.id}`)
      .send({});
    const forbiddenMutation = await tasksFor(user.accessToken)
      .patch(`/api/v1/tasks/${created.id}`)
      .send({ ownerId: user.email });
    const forbiddenCreate = await tasksFor(user.accessToken).post("/api/v1/tasks").send({
      title: "Forged owner",
      ownerId: randomUUID(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const invalidId = await tasksFor(user.accessToken).get("/api/v1/tasks/not-a-uuid");
    const missingTask = await tasksFor(user.accessToken).get(
      `/api/v1/tasks/${randomUUID()}`,
    );

    expect(emptyPatch.status).toBe(400);
    expect(forbiddenMutation.status).toBe(400);
    expect(forbiddenCreate.status).toBe(400);
    expect(invalidId.status).toBe(400);
    expect(missingTask.status).toBe(404);

    const deletion = await tasksFor(user.accessToken).delete(
      `/api/v1/tasks/${created.id}`,
    );
    const afterDelete = await tasksFor(user.accessToken).get(
      `/api/v1/tasks/${created.id}`,
    );
    expect(deletion.status).toBe(204);
    expect(deletion.text).toBe("");
    expect(afterDelete.status).toBe(404);
  });

  it("prevents cross-user retrieval, search, update, and deletion without mutating foreign data", async () => {
    const owner = await createUser();
    const other = await createUser();
    const foreignTask = await createOwnedTask(owner.accessToken, {
      title: "Private planning notes",
      description: "owned by another user",
    });
    const ownTask = await createOwnedTask(other.accessToken, {
      title: "Private planning notes",
    });

    const hiddenGet = await tasksFor(other.accessToken).get(
      `/api/v1/tasks/${foreignTask.id}`,
    );
    const hiddenUpdate = await tasksFor(other.accessToken)
      .patch(`/api/v1/tasks/${foreignTask.id}`)
      .send({ title: "Unauthorized mutation" });
    const hiddenDelete = await tasksFor(other.accessToken).delete(
      `/api/v1/tasks/${foreignTask.id}`,
    );
    const listed = await tasksFor(other.accessToken)
      .get("/api/v1/tasks")
      .query({ search: "private" });
    const counts = taskListResponseSchema.parse(listed.body);
    const storedForeignTask = await prisma.task.findUniqueOrThrow({
      where: { id: foreignTask.id },
    });

    expect(hiddenGet.status).toBe(404);
    expect(hiddenUpdate.status).toBe(404);
    expect(hiddenDelete.status).toBe(404);
    expect(counts.totalItems).toBe(1);
    expect(counts.items.map((task) => task.id)).toEqual([ownTask.id]);
    expect(storedForeignTask.title).toBe("Private planning notes");
  });

  it("combines literal search, filters, bounded pagination, and deterministic allowlisted sorting", async () => {
    const user = await createUser();
    const low = await createOwnedTask(user.accessToken, {
      title: "Alpha 100% report",
      description: "Needle in the details path\\folder",
      status: "TODO",
      priority: "LOW",
      dueDate: "2026-12-09T00:00:00Z",
    });
    const high = await createOwnedTask(user.accessToken, {
      title: "Beta task",
      description: "Search the underscore_value",
      status: "IN_PROGRESS",
      priority: "HIGH",
      dueDate: "2026-12-10T00:00:00Z",
    });
    const medium = await createOwnedTask(user.accessToken, {
      title: "Gamma task",
      status: "DONE",
      priority: "MEDIUM",
    });
    const tiedA = await createOwnedTask(user.accessToken, {
      title: "Same title",
      status: "TODO",
    });
    const tiedB = await createOwnedTask(user.accessToken, {
      title: "Same title",
      status: "TODO",
    });

    const titleSearch = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ search: "ALPHA" });
    const descriptionSearch = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ search: "NEEDLE" });
    const literalPercent = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ search: "%" });
    const literalUnderscore = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ search: "_" });
    const literalBackslash = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ search: "\\" });
    const statusFilter = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ status: "IN_PROGRESS" });
    const priorityFilter = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ priority: "LOW" });
    const dueFilter = await tasksFor(user.accessToken).get("/api/v1/tasks").query({
      dueFrom: "2026-12-09T00:00:00Z",
      dueTo: "2026-12-10T00:00:00Z",
    });
    const combined = await tasksFor(user.accessToken).get("/api/v1/tasks").query({
      status: "TODO",
      priority: "LOW",
      dueFrom: "2026-12-09T00:00:00Z",
      dueTo: "2026-12-09T00:00:00Z",
      search: "alpha",
    });
    const titleAscending = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ sortBy: "title", sortOrder: "asc" });
    const titleDescending = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ sortBy: "title", sortOrder: "desc" });
    const priorityAscending = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ sortBy: "priority", sortOrder: "asc" });
    const priorityDescending = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ sortBy: "priority", sortOrder: "desc" });
    const statusAscending = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ sortBy: "status", sortOrder: "asc" });
    const statusDescending = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ sortBy: "status", sortOrder: "desc" });
    const dueAscending = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ sortBy: "dueDate", sortOrder: "asc" });
    const dueDescending = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ sortBy: "dueDate", sortOrder: "desc" });
    const firstPage = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ page: 1, pageSize: 2 });
    const secondPage = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ page: 2, pageSize: 2 });
    const empty = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ search: "not-present" });
    const invalidRange = await tasksFor(user.accessToken).get("/api/v1/tasks").query({
      dueFrom: "2026-12-11T00:00:00Z",
      dueTo: "2026-12-09T00:00:00Z",
    });
    const excessivePageSize = await tasksFor(user.accessToken)
      .get("/api/v1/tasks")
      .query({ pageSize: 101 });
    const allSortFields = await Promise.all(
      ["createdAt", "updatedAt", "dueDate", "title", "priority", "status"].flatMap(
        (sortBy) =>
          ["asc", "desc"].map((sortOrder) =>
            tasksFor(user.accessToken).get("/api/v1/tasks").query({ sortBy, sortOrder }),
          ),
      ),
    );

    const parsedTitleSearch = taskListResponseSchema.parse(titleSearch.body);
    const parsedDescriptionSearch = taskListResponseSchema.parse(descriptionSearch.body);
    const parsedPercentSearch = taskListResponseSchema.parse(literalPercent.body);
    const parsedUnderscoreSearch = taskListResponseSchema.parse(literalUnderscore.body);
    const parsedBackslashSearch = taskListResponseSchema.parse(literalBackslash.body);
    const parsedStatus = taskListResponseSchema.parse(statusFilter.body);
    const parsedPriority = taskListResponseSchema.parse(priorityFilter.body);
    const parsedDueDate = taskListResponseSchema.parse(dueFilter.body);
    const parsedCombined = taskListResponseSchema.parse(combined.body);
    const parsedAscending = taskListResponseSchema.parse(titleAscending.body);
    const parsedDescending = taskListResponseSchema.parse(titleDescending.body);
    const parsedPriorityAscending = taskListResponseSchema.parse(priorityAscending.body);
    const parsedPriorityDescending = taskListResponseSchema.parse(
      priorityDescending.body,
    );
    const parsedStatusAscending = taskListResponseSchema.parse(statusAscending.body);
    const parsedStatusDescending = taskListResponseSchema.parse(statusDescending.body);
    const parsedDueAscending = taskListResponseSchema.parse(dueAscending.body);
    const parsedDueDescending = taskListResponseSchema.parse(dueDescending.body);
    const parsedFirstPage = taskListResponseSchema.parse(firstPage.body);
    const parsedSecondPage = taskListResponseSchema.parse(secondPage.body);
    const parsedEmpty = taskListResponseSchema.parse(empty.body);

    expect(parsedTitleSearch.items.map((task) => task.id)).toEqual([low.id]);
    expect(parsedDescriptionSearch.items.map((task) => task.id)).toEqual([low.id]);
    expect(parsedPercentSearch.items.map((task) => task.id)).toEqual([low.id]);
    expect(parsedUnderscoreSearch.items.map((task) => task.id)).toEqual([high.id]);
    expect(parsedBackslashSearch.items.map((task) => task.id)).toEqual([low.id]);
    expect(parsedStatus.items.map((task) => task.id)).toEqual([high.id]);
    expect(parsedPriority.items.map((task) => task.id)).toEqual([low.id]);
    expect(parsedDueDate.totalItems).toBe(2);
    expect(parsedCombined.items.map((task) => task.id)).toEqual([low.id]);
    expect(parsedAscending.items.slice(-2).map((task) => task.id)).toEqual(
      [tiedA.id, tiedB.id].sort(),
    );
    expect(parsedDescending.items[0]?.title).toBe("Same title");
    expect(parsedPriorityAscending.items.map((task) => task.priority)).toEqual([
      "LOW",
      "MEDIUM",
      "MEDIUM",
      "MEDIUM",
      "HIGH",
    ]);
    expect(parsedPriorityDescending.items.map((task) => task.priority)).toEqual([
      "HIGH",
      "MEDIUM",
      "MEDIUM",
      "MEDIUM",
      "LOW",
    ]);
    expect(parsedStatusAscending.items.map((task) => task.status)).toEqual([
      "TODO",
      "TODO",
      "TODO",
      "IN_PROGRESS",
      "DONE",
    ]);
    expect(parsedStatusDescending.items.map((task) => task.status)).toEqual([
      "DONE",
      "IN_PROGRESS",
      "TODO",
      "TODO",
      "TODO",
    ]);
    expect(parsedDueAscending.items.slice(-1)[0]?.dueDate).toBeNull();
    expect(parsedDueDescending.items.slice(-1)[0]?.dueDate).toBeNull();
    expect(allSortFields.every(({ status }) => status === 200)).toBe(true);
    expect(parsedFirstPage).toMatchObject({
      page: 1,
      pageSize: 2,
      totalItems: 5,
      totalPages: 3,
    });
    expect(parsedSecondPage).toMatchObject({
      page: 2,
      pageSize: 2,
      totalItems: 5,
      totalPages: 3,
    });
    expect(
      parsedFirstPage.items.some((task) =>
        parsedSecondPage.items.some((nextTask) => nextTask.id === task.id),
      ),
    ).toBe(false);
    expect(parsedEmpty).toMatchObject({
      items: [],
      totalItems: 0,
      totalPages: 0,
    });
    expect(invalidRange.status).toBe(400);
    expect(excessivePageSize.status).toBe(400);
    expect(medium.priority).toBe("MEDIUM");
  });
});
