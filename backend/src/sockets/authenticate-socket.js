import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function authenticateSocket(socket, next) {
  const token = socket.handshake.auth?.token;

  if (typeof token !== "string" || token.length === 0) {
    return next(new Error("Authentication required."));
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      return next(new Error("Invalid authentication token."));
    }

    socket.data.userId = payload.sub;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return next(new Error("Invalid or expired authentication token."));
    }
    return next(error);
  }
}
