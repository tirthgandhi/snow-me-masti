import mongoose from "mongoose";
import { AppError } from "./app-error.js";

export function toObjectId(value, fieldName = "id") {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw new AppError(`${fieldName} must be a valid ObjectId.`, 400, "INVALID_OBJECT_ID");
  }

  return new mongoose.Types.ObjectId(value);
}
