import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const distDir = path.join(root, "dist");
const lockfile = path.join(root, "package-lock.json");

const forbiddenInBundle = [
  "OPENAI_API_KEY",
  "AZURE_SPEECH_KEY",
  "SAYWELL_PASSCODE",
  "SAYWELL_SESSION_SECRET",
  "hubteam.com",
  "hubspot",
];

const failures = [];

function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
    } else if (/\.(js|mjs|css|html|map)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

if (!fs.existsSync(distDir)) {
  console.error("dist/ directory not found. Run npm run build first.");
  process.exit(1);
}

for (const file of walk(distDir)) {
  const content = fs.readFileSync(file, "utf8");
  for (const token of forbiddenInBundle) {
    if (content.toLowerCase().includes(token.toLowerCase())) {
      failures.push(`Forbidden token "${token}" found in ${path.relative(root, file)}`);
    }
  }
}

if (fs.existsSync(lockfile)) {
  const lockContent = fs.readFileSync(lockfile, "utf8");
  if (/hubteam\.com/i.test(lockContent)) {
    failures.push("Private registry URL (hubteam.com) found in package-lock.json");
  }
}

if (failures.length > 0) {
  console.error("Bundle & dependency verification failed:");
  for (const msg of failures) {
    console.error(`  - ${msg}`);
  }
  process.exit(1);
}

console.log("Verified: zero forbidden secret tokens in dist/ and zero private registry URLs in package-lock.json.");
