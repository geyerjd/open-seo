import assert from "node:assert/strict";
import { test } from "node:test";
import {
  requestLocal,
  requestStorage,
  signedS3Headers,
} from "./storage-http.mjs";

const env = {
  AWS_ACCESS_KEY_ID: "test-access",
  AWS_SECRET_ACCESS_KEY: "test-secret",
  AWS_REGION: "us-east-1",
  S3_ENDPOINT: "http://storage:9000",
  CELLD_BUCKET: "open seo",
};

test("signs deterministic S3 requests without exposing the secret", () => {
  const headers = signedS3Headers({
    method: "PUT",
    url: new URL("http://storage:9000/open%20seo"),
    env,
    now: new Date("2026-12-23T12:34:56Z"),
  });
  assert.equal(headers.host, "storage:9000");
  assert.equal(headers["x-amz-date"], "20261223T123456Z");
  assert.equal(
    headers.authorization,
    "AWS4-HMAC-SHA256 Credential=test-access/20261223/us-east-1/s3/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=59acdb00a9867e8430fc63af74764027a05d917def4ca735206fe3e3f705c1a7",
  );
  assert.equal(
    headers.authorization.includes(env.AWS_SECRET_ACCESS_KEY),
    false,
  );
});

test("matches a known HEAD signature with an explicit port and encoded path", () => {
  const headers = signedS3Headers({
    method: "HEAD",
    url: new URL("https://storage.example:9443/team%20bucket"),
    env: { ...env, AWS_REGION: "us-west-2" },
    now: new Date("2026-12-24T01:02:03Z"),
  });
  assert.equal(headers.host, "storage.example:9443");
  assert.equal(
    headers.authorization,
    "AWS4-HMAC-SHA256 Credential=test-access/20261224/us-west-2/s3/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=c635a48d349bf2c4bbcb1880c7cd90d4574f072c4ffb1609004eceb712519061",
  );
});

test("accepts bucket creation and existing-bucket responses", async () => {
  for (const status of [200, 409]) {
    let request;
    const ok = await requestStorage("create-bucket", env, async (url, init) => {
      request = { url: String(url), init };
      return new Response(null, { status });
    });
    assert.equal(ok, true);
    assert.equal(request.url, "http://storage:9000/open%20seo");
    assert.equal(request.init.method, "PUT");
    assert.match(request.init.headers.authorization, /Signature=[0-9a-f]{64}$/);
  }
});

test("fails closed on storage and local readiness errors", async () => {
  assert.equal(
    await requestStorage(
      "bucket-ready",
      env,
      async () => new Response(null, { status: 503 }),
    ),
    false,
  );
  assert.equal(
    await requestLocal(
      "health",
      async () => new Response(null, { status: 500 }),
    ),
    false,
  );
});

test("rejects query-bearing storage endpoints instead of signing them ambiguously", async () => {
  await assert.rejects(
    requestStorage("bucket-ready", {
      ...env,
      S3_ENDPOINT: "http://storage:9000/root?tenant=other",
    }),
    /must not contain a query or fragment/,
  );
});

test("uses the private operator endpoint for reload", async () => {
  let request;
  const ok = await requestLocal("reload", async (url, init) => {
    request = { url, init };
    return new Response(null, { status: 204 });
  });
  assert.equal(ok, true);
  assert.deepEqual(request, {
    url: "http://127.0.0.1:8081/reload",
    init: { method: "POST", signal: request.init.signal },
  });
});
