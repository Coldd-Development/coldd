// Server-side staff audit entries. The admin panel also logs from the browser,
// but a direct call to an admin function skipped that, so the risky actions
// write their own row here, marked "[server]".

// deno-lint-ignore no-explicit-any
export async function staffAudit(admin: any, actorId: string, action: string): Promise<void> {
  try {
    const { data: p } = await admin.from("profiles").select("username, email").eq("id", actorId).maybeSingle();
    const name = String(p?.username || p?.email || actorId).slice(0, 80);
    const { error } = await admin.from("admin_audit_log").insert({
      actor_id: actorId,
      actor_name: name,
      action: ("[server] " + action).slice(0, 500),
    });
    if (error) console.error("[staff-audit] insert failed:", error.message);
  } catch (e) {
    console.error("[staff-audit] failed:", e);
  }
}
