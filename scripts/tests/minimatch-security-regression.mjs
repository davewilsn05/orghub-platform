import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import process from "node:process";
import { log } from "node:console";
const preferred = path.join(
  process.cwd(),
  "node_modules/.pnpm/minimatch@11.0.10",
);
const base = path.resolve(
    process.argv[2] ||
      (fs.existsSync(
        path.join(preferred, "node_modules/minimatch/package.json"),
      )
        ? preferred
        : process.cwd()),
  ),
  req = createRequire(path.join(base, "package.json")),
  mm = req("minimatch"),
  tests = [];
function check(name, fn) {
  fn();
  tests.push(name);
}
check("long wildcard compilation stays within bounded child process", () => {
  const child = spawnSync(
    process.execPath,
    [
      "--max-old-space-size=128",
      "-e",
      `const assert=require('node:assert/strict');const mm=require(process.argv[1]);const p=Array(24000).fill('*').join('/');const m=new mm.Minimatch(p);assert.ok(m.match(Array(24000).fill('a').join('/')));`,
      req.resolve("minimatch"),
    ],
    { encoding: "utf8", timeout: 4000 },
  );
  assert.equal(child.error, undefined, child.error?.message);
  assert.equal(child.status, 0, child.stderr);
});
check("leading ! escaped literals do not grant unrelated matches", () => {
  const p = mm.escape("!secret.txt");
  assert.equal(mm.minimatch("!secret.txt", p), true);
  assert.equal(mm.minimatch("passwd", p), false);
});
check("leading # escaped literals are not comments", () => {
  const p = mm.escape("#notes.md");
  assert.equal(mm.minimatch("#notes.md", p), true);
  assert.equal(mm.minimatch("other.md", p), false);
});
check(
  "escaped backslash wildcard remains literal with caller brace group",
  () => {
    const p = mm.escape("x\\*") + ".{js,ts}";
    assert.equal(mm.minimatch("x\\*.js", p, { platform: "posix" }), true);
    assert.equal(
      mm.minimatch("x\\anything.js", p, { platform: "posix" }),
      false,
    );
  },
);
check("Windows no-escape brace literals do not broaden matching", () => {
  const opt = { windowsPathsNoEscape: true, magicalBraces: true };
  const p = mm.escape("x{a,b}", opt);
  assert.equal(mm.minimatch("x{a,b}", p, opt), true);
  assert.equal(mm.minimatch("xa", p, opt), false);
});
check(
  "ordinary brace ranges preserve every expected match and reject out-of-range",
  () => {
    const m = new mm.Minimatch("{x,*}/{0..999}", { optimizationLevel: 2 });
    for (let i = 0; i < 1000; i++) {
      assert.equal(m.match("x/" + i), true);
      assert.equal(m.match("y/" + i), true);
    }
    assert.equal(m.match("y/1000"), false);
  },
);
log(
  JSON.stringify(
    {
      base,
      version: req("minimatch/package.json").version,
      passed: tests.length,
      tests,
      limitations: [
        "Bounded child-process regression is not a universal timing guarantee.",
        "Windows matching options tested on macOS, not native Windows execution.",
      ],
    },
    null,
    2,
  ),
);
