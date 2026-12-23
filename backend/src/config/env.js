import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().max(65_535).default(5000),
  MONGODB_DB_NAME: z.string().trim().min(1).default("snow_me_masti"),
  MONGODB_URI: z.string().default("").refine(
    (value) => value === "" || value.startsWith("mongodb+srv://"),
    "MONGODB_URI must be a MongoDB Atlas mongodb+srv URI",
  ),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must contain at least 32 characters"),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
});

export const env = envSchema.parse(process.env);
