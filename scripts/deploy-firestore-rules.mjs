/**
 * Releases firestore.rules to Cloud Firestore (project from the service account).
 * Uses Admin SDK Security Rules API (same approach as net-worth-tracker).
 *
 * Usage:
 *   FIREBASE_SERVICE_ACCOUNT='{...json...}' node scripts/deploy-firestore-rules.mjs
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { initializeApp, cert } = require("firebase-admin/app");
const { getSecurityRules } = require("firebase-admin/security-rules");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RULES_PATH = resolve(root, "firestore.rules");

const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT?.trim() ?? "";
if (!rawServiceAccount) {
  console.error("FIREBASE_SERVICE_ACCOUNT is not set.");
  process.exit(1);
}

let serviceAccount;
try {
  serviceAccount = JSON.parse(rawServiceAccount);
} catch {
  console.error("FIREBASE_SERVICE_ACCOUNT is not valid JSON.");
  process.exit(1);
}

const source = readFileSync(RULES_PATH, "utf8");
const app = initializeApp({
  credential: cert(serviceAccount),
  projectId: serviceAccount.project_id,
});

const ruleset = await getSecurityRules(app).releaseFirestoreRulesetFromSource(source);
console.log(`Released firestore.rules as ${ruleset.name}`);
