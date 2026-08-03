import { storage } from "@/lib/storage";
import type { PMNode } from "@/lib/editor/convert";

/** At most one autosave snapshot per this window; explicit events always snapshot. */
const AUTOSAVE_SNAPSHOT_MINUTES = 10;

/**
 * Called from autosave paths: snapshots the incoming doc unless a snapshot
 * was taken recently. Never throws; history is best-effort and must not
 * break saving.
 */
export async function maybeSnapshotOnSave(sessionId: string, doc: PMNode, author: string): Promise<void> {
  try {
    const versions = await storage().listVersions(sessionId);
    const latest = versions[0];
    if (latest && Date.now() - new Date(latest.createdAt).getTime() < AUTOSAVE_SNAPSHOT_MINUTES * 60_000) {
      return;
    }
    await storage().addVersion(sessionId, `Autosave (${author})`, doc);
  } catch {
    // best-effort
  }
}

export async function snapshot(sessionId: string, label: string, doc: PMNode): Promise<void> {
  try {
    await storage().addVersion(sessionId, label, doc);
  } catch {
    // best-effort
  }
}
