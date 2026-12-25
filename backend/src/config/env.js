import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().max(65_535).default(5000),
  MONGODB_DB_NAME: z.string().trim().min(1).default("snow_me_masti"),
  MONGODB_URI: z.string().default(""),
  JWT_SECRET: z.string().min(32).default("local-scatter-dev-secret-key-32chars-minimum"),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
});

export const env = envSchema.parse(process.env);
