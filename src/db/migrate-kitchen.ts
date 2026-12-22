// Creates the kitchen constructor's kc_* tables if they are missing
// (src/db/kitchen.sql: CREATE ... IF NOT EXISTS only, nothing is dropped or
// altered). Runs from .github/workflows/kitchen-db.yml before each deploy
// that changes them; safe to run any number of times.
//
//   npx tsx src/db/migrate-kitchen.ts
//
// KC_OPEN_SECTION=1 also turns the /kitchen-constructor section on, but only
// if nobody has set it yet: a later «Скрыть раздел» in the admin panel wins.

import { readFileSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const file = readFileSync(path.join(__dirname, "kitchen.sql"), "utf8");
  // Statements are separated by blank lines; DO blocks contain ';' themselves.
  const statements = file
    .split(/\n\s*\n/)
    .map((s) => s.split("\n").filter((l) => !l.startsWith("--")).join("\n").trim())
    .filter(Boolean);
  for (const s of statements) await sql.query(s);
  console.log(`kc_* schema: ${statements.length} statements applied`);

  if (process.env.KC_OPEN_SECTION === "1") {
    await sql.query(`INSERT INTO site_settings (key, value) VALUES ('kitchen_constructor_enabled', '1') ON CONFLICT (key) DO NOTHING`);
    console.log("kitchen constructor section: enabled unless already set");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
