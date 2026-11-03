import { describe, expect, it } from "vitest";
import {
  assertSafePlateCommand,
  checkPlates,
  findClosedLock,
  scenePlateFiles,
  splitPlateCommands,
} from "./rebuild-closed-lock.js";

const manifest = {
  approved: [
    {
      slug: "r325-ganesha-rainbow-rings-master",
      source: "sources/approved/r325-ganesha-rainbow-rings.png",
      sourceSha256: "aa",
      lock: "recipes/locks/r325-ganesha-rainbow-rings-master.json",
      sceneSha256: "bb",
      gate: "recipes/locks/r325-ganesha-rainbow-rings-master.gate.json",
      plates:
        "node scripts/locks/r325-build-halo-plates.mjs && node scripts/locks/r325-build-counterflow.mjs && cp out/manual-runs/r325-ganesha-rainbow-rings-master/layers/deity.png out/manual-runs/r325-ganesha-rainbow-rings-master/layers/deity-v8.png && node scripts/locks/r325-build-knee-hold.mjs",
    },
    {
      slug: "r242-handface-phase-river-gatepass",
      source: "sources/approved/r242-hand-face.png",
      sourceSha256: "cc",
      lock: "recipes/locks/r242-handface-phase-river-gatepass.json",
      sceneSha256: "dd",
      gate: "recipes/locks/r242-handface-phase-river-gatepass.gate.json",
    },
  ],
};

describe("findClosedLock", () => {
  it("resolves a unique prefix", () => {
    expect(findClosedLock(manifest, "r325").slug).toBe("r325-ganesha-rainbow-rings-master");
  });

  it("throws when missing", () => {
    expect(() => findClosedLock(manifest, "r999")).toThrow(/no lock/);
  });
});

describe("splitPlateCommands", () => {
  it("returns empty when plates omitted", () => {
    expect(splitPlateCommands(undefined)).toEqual([]);
  });

  it("splits r325 plates into node + workdir cp only", () => {
    const cmds = splitPlateCommands(manifest.approved[0].plates);
    expect(cmds).toHaveLength(4);
    for (const cmd of cmds) expect(() => assertSafePlateCommand(cmd)).not.toThrow();
  });

  it("rejects a shell pipe", () => {
    expect(() => assertSafePlateCommand("node scripts/locks/x.mjs | rm -rf /")).toThrow(/unsafe/);
  });
});

describe("assertSafePlateCommand — committed plate assets", () => {
  it("allows copying a committed lock asset into the work dir", () => {
    expect(() =>
      assertSafePlateCommand(
        "cp recipes/locks/assets/r404-ganesha-om-cosmos/flow-halo-counter.png out/manual-runs/r404-ganesha-om-cosmos/layers/flow-halo-counter.png",
      ),
    ).not.toThrow();
  });
  it("still refuses a copy out of anywhere else", () => {
    expect(() => assertSafePlateCommand("cp /etc/passwd out/manual-runs/x/layers/a.png")).toThrow();
  });
});

describe("scenePlateFiles", () => {
  it("lists each layers/*.png once, sorted", () => {
    const scene = { layers: [{ file: "layers/b.png", animation: { phaseField: "layers/a.png", flowField: "layers/b.png" } }] };
    expect(scenePlateFiles(scene)).toEqual(["layers/a.png", "layers/b.png"]);
  });
});

describe("checkPlates", () => {
  const shas: Record<string, string> = { "layers/a.png": "aa", "layers/b.png": "bb" };
  const shaOf = (f: string) => shas[f];
  it("reports a plate the scene reads but the rebuild did not write", () => {
    expect(checkPlates(["layers/a.png", "layers/c.png"], shaOf)).toEqual({ missing: ["layers/c.png"], mismatched: [] });
  });
  it("reports a plate whose bytes differ from the final's", () => {
    expect(checkPlates(["layers/a.png", "layers/b.png"], shaOf, { "layers/a.png": "aa", "layers/b.png": "xx" })).toEqual({
      missing: [],
      mismatched: ["layers/b.png"],
    });
  });
  it("passes when every plate exists and matches", () => {
    expect(checkPlates(["layers/a.png"], shaOf, { "layers/a.png": "aa" })).toEqual({ missing: [], mismatched: [] });
  });
});
