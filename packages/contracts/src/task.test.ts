import { describe, expect, it } from "vitest";
import {
  createTaskRequestSchema,
  taskIdSchema,
  taskListQuerySchema,
  taskResponseSchema,
  updateTaskRequestSchema,
} from "./task.js";

describe("task contracts", () => {
  it("trims and validates task titles and applies creation defaults", () => {
    expect(createTaskRequestSchema.parse({ title: "  Plan release  " })).toEqual({
      title: "Plan release",
      status: "TODO",
      priority: "MEDIUM",
    });
    expect(createTaskRequestSchema.safeParse({ title: "   " }).success).toBe(false);
    expect(createTaskRequestSchema.safeParse({ title: "x".repeat(121) }).success).toBe(
      false,
    );
  });

  it("accepts valid nullable fields and rejects invalid enums, dates, and unknown fields", () => {
    expect(
      createTaskRequestSchema.safeParse({
        title: "Write tests",
        description: null,
        dueDate: "2026-12-09T12:00:00+02:00",
        status: "IN_PROGRESS",
        priority: "HIGH",
      }).success,
    ).toBe(true);
    expect(
      createTaskRequestSchema.safeParse({ title: "Task", status: "BLOCKED" }).success,
    ).toBe(false);
    expect(
      createTaskRequestSchema.safeParse({ title: "Task", dueDate: "2026-12-09" }).success,
    ).toBe(false);
    expect(
      createTaskRequestSchema.safeParse({ title: "Task", ownerId: "untrusted" }).success,
    ).toBe(false);
  });

  it("rejects empty updates and forbidden mutation fields while allowing nullable clears", () => {
    expect(updateTaskRequestSchema.safeParse({}).success).toBe(false);
    for (const forbidden of ["ownerId", "createdAt", "updatedAt"]) {
      expect(
        updateTaskRequestSchema.safeParse({ title: "Update", [forbidden]: "value" })
          .success,
      ).toBe(false);
    }
    expect(updateTaskRequestSchema.parse({ description: null, dueDate: null })).toEqual({
      description: null,
      dueDate: null,
    });
  });

  it("validates task identifiers and parses list defaults and bounds", () => {
    expect(taskIdSchema.safeParse("not-a-uuid").success).toBe(false);
    expect(taskListQuerySchema.parse({})).toMatchObject({
      page: 1,
      pageSize: 20,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    expect(taskListQuerySchema.safeParse({ page: "0" }).success).toBe(false);
    expect(taskListQuerySchema.safeParse({ pageSize: "101" }).success).toBe(false);
    expect(taskListQuerySchema.safeParse({ page: "9007199254740992" }).success).toBe(
      false,
    );
    expect(taskListQuerySchema.safeParse({ page: "1002", pageSize: "100" }).success).toBe(
      false,
    );
  });

  it("validates date ranges, literal search limits, and allowed sorting", () => {
    expect(
      taskListQuerySchema.safeParse({
        dueFrom: "2026-12-10T00:00:00Z",
        dueTo: "2026-12-09T00:00:00Z",
      }).success,
    ).toBe(false);
    expect(taskListQuerySchema.safeParse({ search: "x".repeat(121) }).success).toBe(
      false,
    );
    expect(taskListQuerySchema.safeParse({ sortBy: "ownerId" }).success).toBe(false);
    expect(taskListQuerySchema.safeParse({ status: "BLOCKED" }).success).toBe(false);
  });

  it("requires public task dates to be ISO datetimes", () => {
    expect(
      taskResponseSchema.safeParse({
        id: "50c1c462-4422-4c73-b9f5-3ab3c9f9e3ce",
        title: "Task",
        description: null,
        status: "TODO",
        priority: "MEDIUM",
        dueDate: null,
        createdAt: "2026-12-09T12:00:00Z",
        updatedAt: "2026-12-09",
      }).success,
    ).toBe(false);
  });
});
