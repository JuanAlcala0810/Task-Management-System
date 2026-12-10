import { Router, type RequestHandler } from "express";
import { requireAuth } from "../auth/auth.middleware.js";
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  updateTask,
} from "./task.controller.js";

const preventCaching: RequestHandler = (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Pragma", "no-cache");
  next();
};

export function createTaskRouter(): Router {
  const router = Router();

  router.use(preventCaching);
  router.use(requireAuth);
  router.get("/", listTasks);
  router.post("/", createTask);
  router.get("/:id", getTask);
  router.patch("/:id", updateTask);
  router.delete("/:id", deleteTask);

  return router;
}
