import { AppError } from "../utils/app-error.js";

function readBearerToken(req) {
  const header = req.headers?.authorization;
  if (!header) return null;
  const [scheme, ...rest] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer") return null;
  const token = rest.join(" ").trim();
  return token || null;
}

export function createAuthMiddleware(accountService) {
  function optionalAuth(req, _res, next) {
    const token = readBearerToken(req);
    const payload = token && accountService ? accountService.verifyToken(token) : null;
    if (payload) req.userId = payload.sub;
    next();
  }

  function requireAuth(req, _res, next) {
    const token = readBearerToken(req);
    const payload = token && accountService ? accountService.verifyToken(token) : null;
    if (!payload) {
      return next(new AppError("Sign in to continue.", 401, "AUTH_REQUIRED"));
    }
    req.userId = payload.sub;
    return next();
  }

  return { optionalAuth, requireAuth };
}
