// SERVER ONLY — persists the list of listings the admin removed from the website,
// so a later Hostaway sync does not silently re-import them.
import fs from "fs";
import path from "path";

const FILE_PATH = path.join(process.cwd(), ".data", "removed-listings.json");

export function loadRemovedListingIds(): string[] {
  try {
    const raw = fs.readFileSync(FILE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveRemovedListingIds(ids: string[]): void {
  try {
    fs.mkdirSync(path.dirname(FILE_PATH), { recursive: true });
    fs.writeFileSync(FILE_PATH, JSON.stringify(Array.from(new Set(ids)), null, 2), "utf8");
  } catch (err) {
    console.error("Failed to persist removed listings:", err);
  }
}
