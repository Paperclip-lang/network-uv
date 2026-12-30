import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { test } from "node:test";

test("a worker wakes a TCP wait and cancellation releases the listener", () => {
  const suffix = process.platform === "win32" ? ".exe" : "";
  const executable = resolve(process.env.UV_CORE_LIFECYCLE ?? `build/lifecycle-async${suffix}`);
  const result = spawnSync(executable, [process.execPath], {
    cwd: dirname(executable),
    encoding: "utf8",
    timeout: 10_000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
});
