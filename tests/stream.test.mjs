import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createConnection } from "node:net";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";

const suffix = process.platform === "win32" ? ".exe" : "";

async function start(t, name, args = []) {
  const variable = name === "echo-stream" ? "UV_STREAM_ECHO" : "UV_STREAM_FLOW";
  const executable = resolve(process.env[variable] ?? `build/${name}${suffix}`);
  const child = spawn(executable, args, { cwd: dirname(executable), stdio: ["ignore", "pipe", "inherit"] });
  t.after(() => child.kill());
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const { value } = await lines.next();
  const port = Number(value);
  assert.ok(port > 0 && port <= 65535, value);
  return { port, lines };
}

function connect(t, port) {
  const socket = createConnection({ port, host: "127.0.0.1", allowHalfOpen: true });
  socket.setTimeout(3000, () => socket.destroy(new Error("Timed out waiting for TCP stream")));
  t.after(() => socket.destroy());
  return socket;
}

async function readAll(socket) {
  const chunks = [];
  for await (const chunk of socket) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function expectLines(lines, expected) {
  for (const line of expected) assert.equal((await lines.next()).value, line);
}

test("event-driven echo handles concurrent clients and binary payloads", { timeout: 8000 }, async t => {
  const { port, lines } = await start(t, "echo-stream");
  const idle = connect(t, port);
  await once(idle, "connect");
  const client = connect(t, port);
  const payload = Buffer.alloc(250_123);
  for (let index = 0; index < payload.length; index++) payload[index] = index % 251;
  client.end(payload);
  assert.deepEqual(await readAll(client), payload);
  await expectLines(lines, ["end", "finish", "close"]);
  idle.end("second client");
  assert.equal((await readAll(idle)).toString(), "second client");
  await expectLines(lines, ["end", "finish", "close"]);
});

test("reports backpressure and drain and can still read after end()", { timeout: 8000 }, async t => {
  const { port, lines } = await start(t, "stream-flow");
  const client = connect(t, port);
  const payload = [];
  client.on("data", chunk => payload.push(chunk));
  await once(client, "end");
  assert.deepEqual(Buffer.concat(payload), Buffer.concat([Buffer.alloc(100_000), Buffer.from("tail")]));
  client.end("L");
  await expectLines(lines, ["backpressure", "drain", "finish", "L", "end", "close"]);
});

test("refuses a write above the queue limit and emits error before close", { timeout: 8000 }, async t => {
  const { port, lines } = await start(t, "stream-flow", ["overflow"]);
  const client = connect(t, port);
  assert.equal((await readAll(client)).length, 0);
  client.end();
  await expectLines(lines, ["rejected", "error", "failed close"]);
});

test("destroy emits close without error even before the first read", { timeout: 8000 }, async t => {
  const { port, lines } = await start(t, "stream-flow", ["destroy"]);
  const client = connect(t, port);
  assert.equal((await readAll(client)).length, 0);
  client.end();
  await expectLines(lines, ["closed"]);
});
