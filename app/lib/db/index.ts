import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://merchant:merchant@localhost:5432/merchant_scout";

declare global {
  // eslint-disable-next-line no-var
  var __dbClient: ReturnType<typeof postgres> | undefined;
}

const client = global.__dbClient ?? postgres(connectionString, { max: 10 });
if (process.env.NODE_ENV !== "production") {
  global.__dbClient = client;
}

export const db = drizzle(client, { schema, casing: "snake_case" });
export type DB = typeof db;
export { schema };
