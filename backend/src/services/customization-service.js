import { User } from "../models/User.js";
import { PlayerCustomization } from "../models/PlayerCustomization.js";
import { customizationUpdateSchema } from "../validators/database-schemas.js";
import { toObjectId } from "../utils/object-id.js";
import { AppError } from "../utils/app-error.js";

export async function updateCustomization(userIdValue, input) {
  const userId = toObjectId(userIdValue, "userId");
  const update = customizationUpdateSchema.parse(input);
  const activeUser = await User.exists({ _id: userId, accountStatus: "active" });

  if (!activeUser) {
    throw new AppError("Active user not found.", 404, "USER_NOT_FOUND");
  }

  return PlayerCustomization.findOneAndUpdate(
    { userId },
    { $set: update, $setOnInsert: { userId } },
    { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
}
