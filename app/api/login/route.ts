import { setOwnerCookie, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  const { password } = (await req.json()) as { password?: string };
  if (!password || !verifyPassword(password)) {
    return Response.json({ error: "wrong password" }, { status: 401 });
  }
  await setOwnerCookie();
  return Response.json({ ok: true });
}
