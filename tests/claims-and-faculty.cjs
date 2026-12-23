// Run after a production build. Exercise Next routes and actions with a stateful
// Supabase HTTP fixture. No database, browser session or credentials are used.
const assert = require("node:assert/strict");
const { Socket } = require("node:net");
const { test } = require("node:test");
process.env.NODE_ENV = "production";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.invalid";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-only";

const { createServerClient } = require("@supabase/ssr");
const { encodeReply } = require("next/dist/compiled/react-server-dom-webpack/client.node");
const { MockedRequest, MockedResponse } = require("next/dist/server/lib/mock-request");
const next = require("next");

test("campus roles, claim eligibility, submission, activity and faculty review", async t => {
  const { node } = require("../.next/server/server-reference-manifest.json");
  const action = Object.keys(node).find(key => node[key].exportedName === "manageClaim");
  assert.ok(action);
  const [one, two, admin] = ["student1@student.ac.in", "student2@student.ac.in", "admin@faculty.ac.in"]
    .map(email => ({ id: crypto.randomUUID(), email, email_confirmed_at: "2026-01-01" }));
  const item = { id: crypto.randomUUID(), title: "Green bag", category: "Bags", location: "Central Library",
    description: "Found near the door", reporter_id: one.id, item_date: "2026-06-07", status: "open", report_type: "found" };
  const claims = [];
  const calls = [];
  let user, cookies, hideReadback = false, profileEmail = null;
  const original = global.fetch;
  global.fetch = async (input, init) => {
    const { pathname, searchParams: q } = new URL(input);
    if (pathname === "/auth/v1/token") return Response.json({
      access_token: "mock_access", refresh_token: "mock_refresh", token_type: "bearer", expires_in: 3600, user,
    });
    if (pathname === "/auth/v1/user") return Response.json({ ...user, user_metadata: { role: "faculty" } });
    if (pathname === "/rest/v1/profiles") {
      assert.equal(q.get("id"), "eq." + user.id);
      return Response.json([{ id: user.id, role: user === admin ? "faculty" : "student", email: user === admin ? profileEmail : user.email }]);
    }
    if (pathname === "/rest/v1/items") {
      assert.equal(q.get("claims.claimant_id"), "eq." + user.id);
      assert.equal(q.get("claims.status"), "in.(pending,approved)");
      assert.ok(q.get("select").includes("claims(id)"));
      const active = claims.filter(c => c.claimant_id === user.id && c.status === "pending");
      return Response.json([{ ...item, claims: active.map(({ id }) => ({ id })) }]);
    }
    if (pathname === "/rest/v1/claims") {
      let rows = claims;
      if (q.has("claimant_id")) rows = rows.filter(c => q.get("claimant_id") === "eq." + c.claimant_id);
      if (q.has("items.reporter_id")) rows = rows.filter(() => q.get("items.reporter_id") === "eq." + one.id);
      if (q.has("item_id")) {
        assert.equal(q.get("item_id"), "eq." + item.id);
        assert.equal(q.get("claimant_id"), "eq." + user.id);
        rows = hideReadback ? [] : rows.filter(c => c.status === "pending");
      }
      return Response.json(rows.map(c => ({ ...c, items: item })));
    }
    if (pathname === "/rest/v1/rpc/manage_claim") {
      const args = JSON.parse(init.body);
      calls.push(args);
      assert.equal(args.p_item_id, item.id);
      assert.equal("role" in args, false);
      if (args.p_action === "submit") {
        if (user === one) return Response.json({ message: "claim_forbidden" }, { status: 400 });
        if (claims.some(c => c.claimant_id === user.id && c.status === "pending")) {
          return Response.json({ code: "23505", message: "duplicate" }, { status: 409 });
        }
        if (!hideReadback) claims.push({ id: crypto.randomUUID(), status: "pending", claimant_id: user.id,
          ownership_evidence: args.p_description, identifying_details: args.p_details, created_at: new Date().toISOString() });
      } else {
        assert.equal(user, admin);
        const claim = claims.find(c => c.id === args.p_claim_id);
        claim.status = args.p_action === "approve" ? "approved" : "rejected";
        if (claim.status === "approved") item.status = "claimed";
      }
      return new Response(null, { status: 204 });
    }
    // Next may request an internal Flight response for the redirect destination.
    if (pathname === "/activity" || pathname === "/explore/" + item.id) return new Response(null, { status: 204 });
    throw new Error("Unexpected network request");
  };
  const app = next({ dev: false, dir: process.cwd(), hostname: "localhost", port: 3000 });
  t.after(async () => { await app.close(); global.fetch = original; });
  await app.prepare();

  async function signIn(account) {
    user = account;
    cookies = [];
    const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, "test-only", {
      cookies: { getAll: () => cookies, setAll: changes => { cookies = changes; } },
    });
    await client.auth.signInWithPassword({ email: user.email, password: "mock" });
  }

  const detail = "/explore/" + item.id;
  const submitPage = detail + "/claim";
  async function request(url, decision) {
    const headers = { host: "localhost:3000", cookie: cookies.map(c => c.name + "=" + c.value).join("; ") };
    let body;
    if (decision) {
      const form = new FormData();
      const fields = { account: user.id, item: item.id, action: decision, description: "My green bag from class",
        details: "Hidden label", claim: claims.at(-1)?.id ?? "", view: decision === "submit" ? "claims" : "campus" };
      for (const [key, value] of Object.entries(fields)) form.set(key, value);
      const encoded = new Request("http://localhost" + url, { method: "POST", body: await encodeReply(["", form]) });
      body = Buffer.from(await encoded.arrayBuffer());
      Object.assign(headers, { origin: "http://localhost:3000", "next-action": action, accept: "text/x-component",
        "content-type": encoded.headers.get("content-type"), "content-length": String(body.length) });
    }
    const req = new MockedRequest({ socket: new Socket(), url, method: body ? "POST" : "GET", headers });
    if (body) { req._read = () => {}; req.push(body); req.push(null); }
    const chunks = [];
    const res = new MockedResponse({ resWriter: chunk => { chunks.push(Buffer.from(chunk)); return true; } });
    await app.getRequestHandler()(req, res);
    return { html: Buffer.concat(chunks).toString(), location: res.getHeader("location") ?? res.getHeader("x-action-redirect") };
  }

  await signIn(one);
  assert.doesNotMatch((await request(detail)).html, /Claim this item/);
  assert.doesNotMatch((await request(submitPage)).html, /Submit Claim/);
  assert.match((await request(submitPage, "submit")).html, /permission/);
  assert.equal(claims.length, 0);

  await signIn(two);
  assert.equal((await request("/faculty")).location, "/student");
  assert.equal((await request("/activity?view=campus")).location, "/student");
  for (const url of ["/student", "/explore", detail]) assert.match((await request(url)).html, /Claim this item/);
  item.report_type = "lost";
  assert.doesNotMatch((await request(detail)).html, /Claim this item/);
  item.report_type = "found";
  assert.match((await request(submitPage)).html, /Submit Claim/);
  hideReadback = true;
  assert.match((await request(submitPage, "submit")).html, /verify an active claim/);
  hideReadback = false;
  const destination = detail + "?submitted=1";
  assert.doesNotMatch((await request(destination)).html, /Claim submitted successfully/);
  assert.equal((await request(submitPage, "submit")).location.split(";")[0], destination);
  assert.match((await request(destination)).html, /Claim submitted successfully/);
  assert.doesNotMatch((await request(submitPage)).html, /Submit Claim/);
  assert.match((await request(submitPage, "submit")).html, /active claim already exists/);
  assert.equal(claims.length, 1);
  assert.match((await request("/activity?view=claims")).html, /Hidden label/);
  assert.match((await request(detail)).html, /Claim submitted/);
  assert.doesNotMatch((await request("/student")).html, /Claim this item|Hidden label/);
  const before = calls.length;
  await request("/activity", "approve");
  assert.equal(calls.length, before);

  await signIn(one);
  assert.match((await request("/activity?view=received")).html, /Hidden label/);
  await signIn(admin);
  profileEmail = one.email;
  assert.equal((await request("/faculty")).location, "/login?required=1");
  profileEmail = null;
  assert.match((await request("/faculty")).html, /Review campus claims/);
  profileEmail = admin.email;
  assert.equal((await request("/")).location, "/faculty");
  assert.equal((await request("/student")).location, "/faculty");
  const faculty = await request("/faculty");
  assert.match(faculty.html, /Review campus claims/);
  assert.doesNotMatch(faculty.html, /Hidden label/);
  const queue = "/activity?view=campus";
  const review = await request(queue);
  assert.match(review.html, /Approve claim/);
  assert.match(review.html, /Reject claim/);
  assert.match((await request(queue, "reject")).location, /view=campus&done=reject/);
  await signIn(two);
  assert.match((await request("/activity?view=claims")).html, /Rejected/);
  await request(submitPage, "submit");
  await signIn(admin);
  assert.match((await request(queue, "approve")).location, /view=campus&done=approve/);
  await signIn(two);
  assert.match((await request("/activity?view=claims")).html, /Approved/);
  assert.doesNotMatch((await request(detail)).html, /Claim this item/);
});
