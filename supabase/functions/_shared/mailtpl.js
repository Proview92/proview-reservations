// The layout of every email to a guest (confirmation, change, cancellation, event booking, table alert).
// One copy, used by the booking function (res-book) and by the preview in Settings, Emails to guests, so what the venue
// sees in the preview is what guests get. Plain JavaScript on purpose: the app inlines it, the server imports it.
//
// c = what the venue set up (all optional): { logo, note, policy, footer, phone, web, addr, map, cal }
// d = this email: { venue, head, rows: [text lines], ref, area, extra, link, kind, cal: { title, date, time, mins } }
function mailEsc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function mailNl(s) { return mailEsc(s).replace(/\r?\n/g, "<br>"); }
function mailPad(n) { return (n < 10 ? "0" : "") + n; }
function mailCalLinks(c, d) {
  var x = d.cal; if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(x.date || "") || !/^\d{2}:\d{2}$/.test(x.time || "")) return "";
  var mins = x.mins > 0 ? x.mins : 90, y = +x.date.slice(0, 4), mo = +x.date.slice(5, 7), da = +x.date.slice(8, 10), h = +x.time.slice(0, 2), mi = +x.time.slice(3, 5);
  var e = new Date(Date.UTC(y, mo - 1, da, h, mi + mins)), s0 = x.date.replace(/-/g, "") + "T" + x.time.replace(":", "") + "00",
    e0 = "" + e.getUTCFullYear() + mailPad(e.getUTCMonth() + 1) + mailPad(e.getUTCDate()) + "T" + mailPad(e.getUTCHours()) + mailPad(e.getUTCMinutes()) + "00",
    e1 = e.getUTCFullYear() + "-" + mailPad(e.getUTCMonth() + 1) + "-" + mailPad(e.getUTCDate()) + "T" + mailPad(e.getUTCHours()) + ":" + mailPad(e.getUTCMinutes()) + ":00",
    ti = x.title || ("Booking at " + d.venue), loc = c.addr || d.venue, det = "Reference " + (d.ref || "");
  var g = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(ti) + "&dates=" + s0 + "/" + e0 + "&details=" + encodeURIComponent(det) + "&location=" + encodeURIComponent(loc),
    o = "https://outlook.live.com/calendar/0/deeplink/compose?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent&subject=" + encodeURIComponent(ti) + "&startdt=" + x.date + "T" + x.time + ":00&enddt=" + e1 + "&body=" + encodeURIComponent(det) + "&location=" + encodeURIComponent(loc);
  return '<p style="margin:0;font-size:13px;color:#777">Add to calendar</p><p style="margin:4px 0 0;font-size:15px"><a href="' + mailEsc(g) + '" style="color:#1a56c4;text-decoration:none;margin:0 10px">Google</a><a href="' + mailEsc(o) + '" style="color:#1a56c4;text-decoration:none;margin:0 10px">Outlook</a></p>';
}
function mailHtml(c, d) {
  c = c || {};
  var F = "font-family:Arial,Helvetica,sans-serif;", box = "background:#ffffff;border-radius:10px;padding:18px 20px;margin:0 0 12px;text-align:center;";
  var logo = c.logo ? '<div style="max-width:220px;margin:0 auto 6px;text-align:center"><img src="' + mailEsc(c.logo) + '" alt="' + mailEsc(d.venue) + '" style="max-width:100%;max-height:90px;width:auto;height:auto;border:0"></div>' : "";
  var main = logo + '<p style="margin:0 0 6px;text-align:center;font-size:20px;font-weight:bold;color:#1b1b1b">' + mailEsc(d.venue) + '</p>'
    + '<h2 style="margin:6px 0 12px;text-align:center;font-size:18px;font-weight:normal;color:#444">' + mailEsc(d.head) + '</h2>'
    + (d.guest ? '<p style="margin:0 0 10px;text-align:center;font-size:16px;color:#444">' + mailEsc(d.guest) + '</p>' : "")
    + (d.rows || []).map(function (r, i) { return '<p style="margin:0 0 4px;text-align:center;font-size:16px;' + (i === 0 ? "font-weight:bold;" : "") + 'color:#1b1b1b">' + mailEsc(r) + '</p>'; }).join("")
    + (d.area ? '<p style="margin:0 0 4px;text-align:center;font-size:15px;color:#444">' + mailEsc(d.area) + '</p>' : "")
    + (d.extra ? '<p style="margin:12px 0 0;text-align:center;font-size:15px;color:#444">' + mailEsc(d.extra) + '</p>' : "")
    + (d.button ? '<p style="margin:16px 0 0;text-align:center"><a href="' + mailEsc(d.button.href) + '" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#1b1b1b;color:#ffffff;text-decoration:none;font-weight:bold">' + mailEsc(d.button.text) + '</a></p>' : "")
    + (d.link ? '<p style="margin:16px 0 0;text-align:center;font-size:15px"><a href="' + mailEsc(d.link) + '" style="color:#1a56c4;text-decoration:none">manage reservation</a> &nbsp;|&nbsp; <a href="' + mailEsc(d.link) + '" style="color:#1a56c4;text-decoration:none">cancel reservation</a></p>' : "");
  var cal = c.cal !== false && d.kind !== "cancelled" && d.kind !== "alert" ? mailCalLinks(c, d) : "";
  var cont = [], tel = String(c.phone || "").replace(/[^0-9+]/g, "");
  if (c.addr) cont.push('<p style="margin:0;font-size:14px;color:#555">' + mailEsc(c.addr) + '</p>');
  if (tel) cont.push('<p style="margin:6px 0 0;font-size:15px"><a href="tel:' + mailEsc(tel) + '" style="color:#1a56c4;text-decoration:none">' + mailEsc(c.phone) + '</a></p>');
  var lk = [];
  if (c.map !== false && c.addr) lk.push('<a href="' + mailEsc("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(d.venue + ", " + c.addr)) + '" style="color:#1a56c4;text-decoration:none">map</a>');
  if (c.web) lk.push('<a href="' + mailEsc(c.web) + '" style="color:#1a56c4;text-decoration:none">website</a>');
  if (lk.length) cont.push('<p style="margin:6px 0 0;font-size:15px">' + lk.join(" &nbsp;|&nbsp; ") + '</p>');
  var out = '<div style="background:#f3f1ed;padding:18px 10px;' + F + '"><div style="max-width:560px;margin:0 auto">'
    + '<div style="' + box + '">' + main + '</div>'
    + (cal ? '<div style="' + box + 'padding:12px 20px">' + cal + '</div>' : "")
    + (cont.length ? '<div style="' + box + '"><p style="margin:0 0 6px;font-size:14px;font-weight:bold;color:#1b1b1b">Contact</p>' + cont.join("") + '</div>' : "")
    + (c.note ? '<div style="' + box + '"><p style="margin:0 0 8px;font-size:14px;font-weight:bold;color:#1b1b1b">A note from us</p><p style="margin:0;font-size:14px;line-height:1.55;color:#555">' + mailNl(c.note) + '</p></div>' : "")
    + (c.policy && d.kind !== "cancelled" ? '<div style="' + box + '"><p style="margin:0 0 8px;font-size:14px;font-weight:bold;color:#1b1b1b">Cancellation policy</p><p style="margin:0;font-size:14px;line-height:1.55;color:#555">' + mailNl(c.policy) + '</p></div>' : "")
    + (d.ref ? '<div style="background:#dcdad6;border-radius:10px;padding:10px;margin:0 0 12px;text-align:center;font-size:15px;color:#1b1b1b">Your reference is <b style="letter-spacing:.08em">' + mailEsc(d.ref) + '</b></div>' : "")
    + (c.footer ? '<p style="margin:14px 8px 0;text-align:center;font-size:13px;line-height:1.5;color:#666">' + mailNl(c.footer) + '</p>' : "")
    + '<p style="margin:14px 0 0;text-align:center;font-size:12px;color:#777"><a href="https://reservations.proviewcrm.co.uk" style="color:#777;text-decoration:none"><img src="https://reservations.proviewcrm.co.uk/proview-mark.png" width="18" height="18" alt="" style="vertical-align:middle;border:0;border-radius:4px"> <b style="vertical-align:middle">Sent with Proview Reservations</b></a></p>'
    + '</div></div>';
  return out;
}
// The same email as plain text (for mail apps that do not show the design).
function mailText(c, d) {
  c = c || {}; var t = [d.head + " at " + d.venue + ".", ""].concat(d.guest ? [d.guest] : [], d.rows || []);
  if (d.area) t.push(d.area); if (d.ref) t.push("Reference: " + d.ref); if (d.extra) t.push("", d.extra);
  if (d.link) t.push("", "Manage or cancel: " + d.link);
  if (d.button) t.push("", d.button.text + ": " + d.button.href);
  var ct = [c.addr, c.phone, c.web].filter(Boolean); if (ct.length) t.push("", "Contact", ct.join("\n"));
  if (c.note) t.push("", "A note from us", c.note);
  if (c.policy && d.kind !== "cancelled") t.push("", "Cancellation policy", c.policy);
  if (c.footer) t.push("", c.footer);
  return t.join("\n");
}
export { mailHtml, mailText };
