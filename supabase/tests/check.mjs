import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const db = new PGlite();
await db.exec(`create schema auth; create schema storage; create role authenticated; create role anon; create role service_role bypassrls;
create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid')::uuid$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);`);
for (const f of fs.readdirSync("supabase/migrations").sort())
  await db.exec(fs.readFileSync("supabase/migrations/" + f, "utf8"));
await db.exec(fs.readFileSync("supabase/tests/verify.sql", "utf8"));
console.log("database checks passed");
