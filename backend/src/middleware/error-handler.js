import { ZodError } from "zod";
import { AppError } from "../utils/app-error.js";
import { logger } from "../utils/logger.js";

export function notFoundHandler(_req, _res, next) {
  next(new AppError("Route not found.", 404, "NOT_FOUND"));
}

export function errorHandler(error, _req, res, _next) {
  if (error instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "The request did not pass validation.",
        details: error.issues.map(({ path, message }) => ({ path, message })),
      },
    });
  }

  const statusCode = error instanceof AppError ? error.statusCode : 500;
  const code = error instanceof AppError ? error.code : "INTERNAL_ERROR";

  if (statusCode >= 500) {
    logger.error("Request failed.", error);
  }

  return res.status(statusCode).json({
    error: {
      code,
      message: statusCode >= 500 ? "An unexpected server error occurred." : error.message,
    },
  });
}
