// Run after a production build with node --test tests/report-submission.cjs.
// Exercise the actual Next action decoder and Supabase SDK without network calls.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { Socket } = require("node:net");
const { test } = require("node:test");

process.env.NODE_ENV = "production";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.invalid";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-only";

const { createServerClient } = require("@supabase/ssr");
const { encodeReply } = require("next/dist/compiled/react-server-dom-webpack/client.node");
const { MockedRequest, MockedResponse } = require("next/dist/server/lib/mock-request");
const next = require("next");

test("report action returns a compact result and reconciles uncertain writes", async t => {
  const manifest = require("../.next/server/server-reference-manifest.json");
  const action = Object.keys(manifest.node).find(key => manifest.node[key].exportedName === "changeReport");
  assert.ok(action, "Rebuild CampusFind before running this test");
  const user = { id: crypto.randomUUID(), email: "tester@student.ac.in", email_confirmed_at: "2026-01-01" };
  const rows = [];
  const photos = new Set();
  let failure, cookies = [];
  const original = global.fetch;
  global.fetch = async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === "/auth/v1/token") return Response.json({
      access_token: "mock_access", refresh_token: "mock_refresh", token_type: "bearer", expires_in: 3600, user,
    });
    if (pathname === "/auth/v1/user") return Response.json(user);
    if (pathname === "/rest/v1/profiles") return Response.json([{ ...user, role: "student" }]);
    if (pathname === "/rest/v1/items") {
      if (init.method === "POST") {
        if (failure === "denied") return Response.json({ code: "42501", message: "denied" }, { status: 403 });
        rows.push({ ...JSON.parse(init.body), id: crypto.randomUUID() });
        if (failure === "lost insert response") throw new TypeError("Error in input stream");
        return Response.json(rows.slice(-1));
      }
      return Response.json(rows.filter(row => searchParams.get("photo_path") === "eq." + row.photo_path));
    }
    const bucket = "/storage/v1/object/item-photos";
    if (pathname === bucket && init.method === "DELETE") {
      const { prefixes } = JSON.parse(init.body);
      for (const path of prefixes) photos.delete(path);
      return Response.json(prefixes.map(name => ({ name })));
    }
    if (pathname.startsWith(bucket + "/")) {
      const path = pathname.slice(bucket.length + 1);
      assert.ok(path.startsWith(user.id + "/"));
      assert.ok(init.body instanceof ArrayBuffer);
      assert.equal(new Headers(init.headers).get("content-type"), "image/webp");
      if (failure === "storage denied") return Response.json({ message: "denied" }, { status: 403 });
      photos.add(path);
      if (failure === "lost upload response") throw new TypeError("Error in input stream");
      return Response.json({ Key: path });
    }
    throw new Error("Unexpected network request");
  };

  const app = next({ dev: false, dir: process.cwd(), hostname: "localhost", port: 3000 });
  t.after(async () => { await app.close(); global.fetch = original; });
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, "test-only", {
    cookies: { getAll: () => cookies, setAll: changes => { cookies = changes; } },
  });
  await client.auth.signInWithPassword({ email: user.email, password: "mock" });
  await app.prepare();

  const image = readFileSync("public/images/keys.webp");
  const limit = 5 * 1024 * 1024;
  async function submit(type, photo, problem = "") {
    failure = problem;
    const form = new FormData();
    const fields = { account: user.id, title: "Keys", description: "Blue tag", category: "Accessories",
      location: "Central Library", date: "2026-06-07", type };
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    if (photo) form.set("photo", new File([photo], "keys.webp", { type: "image/webp" }));
    const encoded = new Request("http://localhost/report", { method: "POST", body: await encodeReply([form]) });
    const body = Buffer.from(await encoded.arrayBuffer());
    const request = new MockedRequest({
      socket: new Socket(), url: "/report", method: "POST",
      headers: {
        host: "localhost:3000", origin: "http://localhost:3000", "next-action": action,
        "content-type": encoded.headers.get("content-type"), "content-length": String(body.length),
        accept: "text/x-component", cookie: cookies.map(c => c.name + "=" + c.value).join("; "),
      },
    });
    request._read = () => {};
    request.push(body);
    request.push(null);
    const chunks = [];
    const response = new MockedResponse({ resWriter: chunk => { chunks.push(chunk.toString()); return true; } });
    await app.getRequestHandler()(request, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.getHeader("x-action-revalidated"), undefined, "Avoid streaming the root layout on save");
    return chunks.join("");
  }

  for (const type of ["Lost", "Found"]) {
    for (const photo of [null, image]) {
      const before = rows.length;
      assert.match(await submit(type, photo), /activity\?posted=1/);
      assert.equal(rows.length, before + 1);
      assert.equal(rows.at(-1).report_type, type.toLowerCase());
      assert.equal("reporter_id" in rows.at(-1), false);
    }
  }
  assert.match(await submit("Found", Buffer.concat([image], limit)), /activity\?posted=1/);
  assert.match(await submit("Found", Buffer.alloc(limit + 1)), /up to 5 MB/);
  assert.match(await submit("Found", Buffer.from("corrupt")), /file type/);
  assert.match(await submit("Found", image, "storage denied"), /Photo upload denied/);
  assert.match(await submit("Lost", image, "denied"), /Permission denied/);
  assert.match(await submit("Lost", image, "lost upload response"), /Photo upload failed/);
  assert.equal(rows.length, 5);
  assert.match(await submit("Lost", image, "lost insert response"), /activity\?posted=1/);
  assert.match(await submit("Found", null, "lost insert response"), /"unconfirmed":true/);
  assert.equal(rows.length, 7);
  assert.equal(photos.size, 4);
  assert.deepEqual(photos, new Set(rows.map(row => row.photo_path).filter(Boolean)));
});
