import { requireOwner, authErrorResponse } from "@/lib/auth";
import { storage, getSubstackConfig } from "@/lib/storage";
import { encrypt } from "@/lib/crypto";
import { checkCookieHealth } from "@/lib/substack/client";

export async function GET() {
  try {
    await requireOwner();
    const cfg = await getSubstackConfig();
    if (!cfg) return Response.json({ configured: false });
    const health = await checkCookieHealth(cfg);
    return Response.json({ configured: true, subdomain: cfg.subdomain, cookieOk: health.ok, error: health.error });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await requireOwner();
    const { subdomain, connectSid } = (await req.json()) as { subdomain?: string; connectSid?: string };
    if (!subdomain) return Response.json({ error: "subdomain required" }, { status: 400 });

    const clean = subdomain.replace(/^https?:\/\//, "").replace(/\.substack\.com.*$/, "");

    // Validate before saving so a bad paste is caught immediately.
    if (connectSid) {
      const health = await checkCookieHealth({ subdomain: clean, connectSid });
      if (!health.ok) return Response.json({ error: `Cookie check failed: ${health.error}` }, { status: 400 });
    }

    await storage().saveSettings({
      subdomain: clean,
      cookieCiphertext: connectSid ? encrypt(connectSid) : undefined,
    });
    return Response.json({ ok: true });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
