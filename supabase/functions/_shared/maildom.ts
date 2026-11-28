// Proview Reservations: a venue sending guest emails from its own domain.
//
// A venue may send FROM its own address only when its domain is connected to THAT location in pr_mail_domain and
// verified. A domain belongs to one location: no other location can send from it, even if it types the same address.
//
// Settings, Emails to guests, "Send from your own address":
//   info    → what the location has connected and, when the set-up key is present, the DNS records and their state
//   connect → adds the domain to the Resend account and reserves it for this location
//   check   → asks Resend to look at the DNS records again
//   remove  → takes back a domain that was never verified (a verified one is changed by Proview)
//
// Secret: RES_RESEND_ADMIN_KEY, a Resend key with full access (the sending key in RESEND_API_KEY cannot manage domains).
// Without it, domains already connected keep working and the screen says set-up is done by Proview.
// deno-lint-ignore-file no-explicit-any
type Any = any;
export const FREE_MAIL = /@(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|rocketmail|icloud|me|mac|aol|proton|protonmail|pm|gmx|mail|zoho|btinternet|btopenworld|sky|talktalk|virginmedia|ntlworld|blueyonder|tiscali|o2|orange)\.[a-z.]+$/i;
const DOM_OK = /^(?=.{4,120}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
export const domOf = (addr: unknown) => { const d = String(addr || "").trim().toLowerCase().split("@")[1] || ""; return DOM_OK.test(d) ? d : ""; };
const adminKey = () => Deno.env.get("RES_RESEND_ADMIN_KEY") || "";
export const domReady = () => !!adminKey();

// May this location send from this domain? Remembered for two minutes so a busy evening does not ask the database each time.
const okCache = new Map<string, { t: number; ok: boolean }>();
export async function ownOk(db: Any, site: string, dom: string): Promise<boolean> {
  if (!dom || !site) return false;
  const k = site + "|" + dom, c = okCache.get(k);
  if (c && c.t > Date.now()) return c.ok;
  let ok = false;
  try {
    const r = await db.from("pr_mail_domain").select("site_id,status").eq("domain", dom).maybeSingle();
    ok = !r.error && !!r.data && r.data.site_id === site && r.data.status === "verified";
  } catch (_e) { ok = false; }
  okCache.set(k, { t: Date.now() + 12e4, ok });
  return ok;
}

async function rs(path: string, method = "GET", body?: unknown): Promise<{ ok: boolean; status: number; data: Any }> {
  const r = await fetch("https://api.resend.com" + path, { method, headers: { Authorization: "Bearer " + adminKey(), "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  let data: Any = null;
  try { data = await r.json(); } catch (_e) { /* no body */ }
  if (!r.ok) console.error("resend domains", method, path, r.status, JSON.stringify(data || {}).slice(0, 300));
  return { ok: r.ok, status: r.status, data };
}
const stOf = (s: unknown) => { const x = String(s || ""); return x === "verified" ? "verified" : x === "failed" || x === "temporary_failure" ? "failed" : "pending"; };
const recs = (d: Any) => ((d && d.records) || []).filter((x: Any) => x && x.name && x.value).map((x: Any) => ({
  what: String(x.record || ""), type: String(x.type || ""), name: String(x.name || ""), value: String(x.value || ""),
  priority: x.priority == null ? "" : String(x.priority), ok: String(x.status || "") === "verified",
}));
const findId = async (dom: string) => { const l = await rs("/domains"); const a = (l.data && l.data.data) || []; const h = a.find((x: Any) => String(x.name || "").toLowerCase() === dom); return h ? String(h.id) : ""; };

type Out = { state: string; domain: string; records?: Any[]; ready: boolean; message?: string };
// state: "none" (nothing connected), "pending", "failed", "verified", "taken" (belongs to another location),
//        "free" (Gmail and the like), "has" (this location already sends from another domain)
export async function domDo(db: Any, site: string, addr: string, act: string): Promise<Out> {
  const dom = domOf(addr), ready = domReady(), out = (state: string, extra: Partial<Out> = {}): Out => ({ state, domain: dom, ready, ...extra });
  if (!dom) return out("none", { message: "Enter your email address first." });
  if (FREE_MAIL.test("x@" + dom)) return out("free");
  const cur = await db.from("pr_mail_domain").select("domain,site_id,resend_id,status").eq("domain", dom).maybeSingle();
  if (cur.error) throw cur.error;
  let row = cur.data as Any;
  if (row && row.site_id !== site) return out("taken");
  const save = async (patch: Any) => { okCache.delete(site + "|" + dom); const u = await db.from("pr_mail_domain").update({ ...patch, checked_at: new Date().toISOString() }).eq("domain", dom).eq("site_id", site); if (u.error) throw u.error; row = { ...row, ...patch }; };
  const fresh = async (verify: boolean): Promise<Out> => {
    if (!ready) return out(row.status);
    let id = row.resend_id || "";
    if (!id) { id = await findId(dom); if (id) await save({ resend_id: id }); }
    if (!id) return out(row.status);
    if (verify && row.status !== "verified") await rs("/domains/" + id + "/verify", "POST");
    const g = await rs("/domains/" + id);
    if (!g.ok) return out(row.status);
    const st = stOf(g.data.status);
    if (st !== row.status) await save({ status: st });
    return out(st, { records: recs(g.data) });
  };

  if (act === "info") return row ? await fresh(false) : out("none");
  if (act === "check") return row ? await fresh(true) : out("none");
  if (act === "remove") {
    if (!row) return out("none");
    if (row.status === "verified") return out("verified", { message: "This domain is in use. Call Proview to change it." });
    if (ready && row.resend_id) await rs("/domains/" + row.resend_id, "DELETE");
    const d = await db.from("pr_mail_domain").delete().eq("domain", dom).eq("site_id", site);
    if (d.error) throw d.error;
    okCache.delete(site + "|" + dom);
    return out("none");
  }
  if (act === "connect") {
    if (row) return await fresh(false);
    if (!ready) return out("none", { message: "Set-up from this screen is not switched on yet. Call Proview and we will connect your domain." });
    const mine = await db.from("pr_mail_domain").select("domain,resend_id,status").eq("site_id", site);
    if (mine.error) throw mine.error;
    const live = (mine.data || []).find((x: Any) => x.status === "verified");
    if (live) return out("has", { message: "This location already sends from " + live.domain + ". Call Proview to change it." });
    // a domain already in the Resend account that no location has connected (Proview's own, or one added by hand) is not up for grabs
    if (await findId(dom)) return out("taken");
    // one unfinished set-up per location: starting another takes the old one back
    for (const x of mine.data || []) { if (x.resend_id) await rs("/domains/" + x.resend_id, "DELETE"); await db.from("pr_mail_domain").delete().eq("domain", x.domain).eq("site_id", site); }
    const ins = await db.from("pr_mail_domain").insert({ domain: dom, site_id: site, status: "pending" });
    if (ins.error) return out("taken");                              // another location got there first
    row = { domain: dom, site_id: site, resend_id: "", status: "pending" };
    const c = await rs("/domains", "POST", { name: dom, region: "eu-west-1" });
    if (!c.ok || !c.data || !c.data.id) {
      await db.from("pr_mail_domain").delete().eq("domain", dom).eq("site_id", site);
      const m = JSON.stringify(c.data || {}).toLowerCase();
      return out("none", { message: /limit|quota|plan|upgrade/.test(m) ? "Proview needs to make room for another domain. Call Proview and we will sort it out." : "This domain could not be added. Check the address, or call Proview." });
    }
    await save({ resend_id: String(c.data.id) });
    return out("pending", { records: recs(c.data) });
  }
  return out(row ? row.status : "none");
}
