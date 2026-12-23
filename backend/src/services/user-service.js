import bcrypt from "bcrypt";
import { User } from "../models/User.js";
import { createUserSchema } from "../validators/database-schemas.js";

const BCRYPT_ROUNDS = 12;

export async function createUserAccount(input) {
  const userInput = createUserSchema.parse(input);
  const passwordHash = await bcrypt.hash(userInput.password, BCRYPT_ROUNDS);
  const user = await User.create({
    username: userInput.username,
    email: userInput.email,
    passwordHash,
    avatar: userInput.avatar ?? null,
  });

  return user.toJSON();
}
