import { createHash, createHmac } from "node:crypto";
import { pathToFileURL } from "node:url";

const EMPTY_SHA256 = createHash("sha256").update("").digest("hex");

function hmac(key, value) {
  return createHmac("sha256", key).update(value).digest();
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function required(env, name) {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function canonicalPath(url) {
  return url.pathname
    .split("/")
    .map((part) => encodeURIComponent(decodeURIComponent(part)))
    .join("/");
}

export function signedS3Headers({ method, url, env, now = new Date() }) {
  const accessKey = required(env, "AWS_ACCESS_KEY_ID");
  const secretKey = required(env, "AWS_SECRET_ACCESS_KEY");
  const region = required(env, "AWS_REGION");
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const shortDate = amzDate.slice(0, 8);
  const host = url.host;
  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${EMPTY_SHA256}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    method,
    canonicalPath(url),
    "",
    canonicalHeaders,
    signedHeaders,
    EMPTY_SHA256,
  ].join("\n");
  const scope = `${shortDate}/${region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256(canonicalRequest),
  ].join("\n");
  const dateKey = hmac(`AWS4${secretKey}`, shortDate);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, "s3");
  const signingKey = hmac(serviceKey, "aws4_request");
  const signature = createHmac("sha256", signingKey)
    .update(stringToSign)
    .digest("hex");
  return {
    host,
    "x-amz-content-sha256": EMPTY_SHA256,
    "x-amz-date": amzDate,
    authorization:
      `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export async function requestStorage(action, env, fetchImpl = fetch) {
  const endpoint = new URL(required(env, "S3_ENDPOINT"));
  if (endpoint.search || endpoint.hash) {
    throw new Error("S3_ENDPOINT must not contain a query or fragment");
  }
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, "")}/${encodeURIComponent(
    required(env, "CELLD_BUCKET"),
  )}`;
  const url = endpoint;
  const method = action === "create-bucket" ? "PUT" : "HEAD";
  const response = await fetchImpl(url, {
    method,
    headers: signedS3Headers({ method, url, env }),
    signal: AbortSignal.timeout(5000),
  });
  await response.body?.cancel().catch(() => undefined);
  if (action === "create-bucket") return response.ok || response.status === 409;
  if (action === "bucket-ready") return response.ok;
  throw new Error(`Unknown storage action: ${action}`);
}

export async function requestLocal(action, fetchImpl = fetch) {
  const target =
    action === "reload"
      ? ["http://127.0.0.1:8081/reload", "POST"]
      : action === "health"
        ? ["http://127.0.0.1:8080/api/health", "GET"]
        : null;
  if (!target) throw new Error(`Unknown local action: ${action}`);
  const response = await fetchImpl(target[0], {
    method: target[1],
    signal: AbortSignal.timeout(5000),
  });
  await response.body?.cancel().catch(() => undefined);
  return response.ok;
}

async function main() {
  const action = process.argv[2];
  const ok = ["create-bucket", "bucket-ready"].includes(action)
    ? await requestStorage(action, process.env)
    : await requestLocal(action);
  if (!ok) process.exitCode = 1;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
