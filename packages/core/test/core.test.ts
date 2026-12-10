import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { audit, clean } from "../src/index";

const fixture = (name: string) => new Uint8Array(readFileSync(join(__dirname, "fixtures", name)));
const dir = mkdtempSync(join(tmpdir(), "provenote-"));

function hasTool(name: string): boolean {
  try {
    execFileSync("which", [name], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const exiftool = hasTool("exiftool");
const c2patool = hasTool("c2patool");
const sips = process.platform === "darwin";

function save(name: string, bytes: Uint8Array): string {
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return path;
}

function exifDump(path: string): string {
  return execFileSync("exiftool", ["-G1", "-s", "-a", path], { encoding: "utf8" });
}

function decodedPixels(path: string): string {
  const out = join(dir, `${Math.random().toString(36).slice(2)}.bmp`);
  execFileSync("sips", ["-s", "format", "bmp", path, "--out", out], { stdio: "ignore" });
  return readFileSync(out).toString("base64");
}

const FULL = ["full.jpg", "full.png", "full.webp", "full.heic"];

describe.each(FULL)("%s", (name) => {
  const bytes = fixture(name);

  it("finds the C2PA manifest and the generative source type", () => {
    const report = audit(bytes);
    expect(report.verdict).toBe("generative");
    const kinds = report.findings.map((f) => f.kind);
    expect(kinds).toContain("c2pa-manifest");
    expect(kinds).toContain("iptc-digital-source-type");
    const c2pa = report.findings.find((f) => f.kind === "c2pa-manifest")!;
    expect(c2pa.detail).toContain("compositeWithTrainedAlgorithmicMedia");
  });

  describe("targeted clean", () => {
    const result = clean(bytes, "targeted");
    const path = save(`targeted-${name}`, result.bytes);

    it("removes the AI markers and keeps the image data", () => {
      expect(result.imageDataIdentical).toBe(true);
      expect(result.after.findings.filter((f) => f.severity === "ai-label")).toEqual([]);
      expect(result.after.verdict).not.toBe("generative");
      expect(result.removed.map((f) => f.kind)).toEqual(expect.arrayContaining(["c2pa-manifest", "iptc-digital-source-type"]));
    });

    it.runIf(exiftool)("leaves no marker for exiftool and keeps the copyright", () => {
      const dump = exifDump(path);
      expect(dump).not.toMatch(/JUMBF|DigitalSourceType|C2PA/);
      expect(dump).toMatch(/Software\s+: Adobe Lightroom/);
      expect(dump).toMatch(/Copyright\s+: \(c\) Jane Photo/);
      expect(dump).toMatch(/Make\s+: Fujifilm/);
      expect(dump).not.toMatch(/Warning/);
    });

    it.runIf(c2patool)("leaves no manifest for c2patool", () => {
      let output = "";
      try {
        output = execFileSync("c2patool", [path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      } catch (error) {
        output = String((error as { stderr?: string }).stderr ?? error);
      }
      expect(output).not.toMatch(/"manifests"\s*:\s*\{\s*"/);
    });

    it.runIf(sips)("decodes to the same pixels", () => {
      expect(decodedPixels(path)).toBe(decodedPixels(save(`orig-${name}`, bytes)));
    });
  });

  describe("full clean", () => {
    const result = clean(bytes, "all");
    const path = save(`all-${name}`, result.bytes);

    it("removes every finding and keeps the image data", () => {
      expect(result.imageDataIdentical).toBe(true);
      expect(result.after.verdict).toBe("clean");
      expect(result.after.findings.filter((f) => f.kind !== "exif")).toEqual([]);
    });

    it.runIf(exiftool)("leaves no metadata for exiftool", () => {
      const dump = exifDump(path);
      expect(dump).not.toMatch(/JUMBF|DigitalSourceType|Copyright|Fujifilm|Lightroom|XMP-/);
      expect(dump).not.toMatch(/Warning/);
    });

    it.runIf(sips)("decodes to the same pixels", () => {
      expect(decodedPixels(path)).toBe(decodedPixels(save(`orig2-${name}`, bytes)));
    });
  });
});

describe("clean files", () => {
  it("reports a camera JPEG without AI traces as clean", () => {
    expect(audit(fixture("base.jpg")).verdict).toBe("clean");
  });

  it("keeps a clean file byte for byte in targeted mode", () => {
    const bytes = fixture("base.jpg");
    expect(clean(bytes, "targeted").bytes).toEqual(bytes);
  });
});

describe("Stable Diffusion PNG", () => {
  it("finds and removes the parameters text", () => {
    const bytes = fixture("sd.png");
    const report = audit(bytes);
    expect(report.verdict).toBe("generative");
    expect(report.findings[0]!.detail).toContain("Sampler");
    const result = clean(bytes, "targeted");
    expect(result.after.verdict).toBe("clean");
    expect(result.imageDataIdentical).toBe(true);
  });
});

describe("Adobe C2PA sample (c2pa-org public test files)", () => {
  it("finds the manifest and removes it", () => {
    const bytes = fixture("adobe-20220124-CA.jpg");
    const report = audit(bytes);
    expect(report.findings.some((f) => f.kind === "c2pa-manifest")).toBe(true);
    const result = clean(bytes, "targeted");
    expect(result.after.findings.some((f) => f.kind === "c2pa-manifest")).toBe(false);
    expect(result.imageDataIdentical).toBe(true);
  });
});

describe("false positives", () => {
  it.runIf(exiftool)("keeps a caption that only looks like an AI word", () => {
    const path = save("caption.jpg", fixture("base.jpg"));
    execFileSync("exiftool", ["-q", "-overwrite_original", "-EXIF:ImageDescription=Imagen de portada, Gemini et clean up du studio", "-EXIF:Software=Adobe Lightroom Classic 15.0", path]);
    const bytes = new Uint8Array(readFileSync(path));
    const report = audit(bytes, { removeSoftware: false });
    expect(report.verdict).toBe("clean");
    expect(report.findings.some((f) => f.removedBy.includes("targeted"))).toBe(false);
    expect(clean(bytes, "targeted", { removeSoftware: false }).bytes).toEqual(bytes);
    const withSoftware = clean(bytes, "targeted", { removeSoftware: true });
    expect(withSoftware.removed.map((f) => f.kind)).toEqual(["software"]);
    expect(exifDump(save("caption-clean.jpg", withSoftware.bytes))).toMatch(/Imagen de portada/);
  });

  it("does not call a plain C2PA capture manifest an AI label", () => {
    const report = audit(fixture("adobe-20220124-CA.jpg"));
    expect(report.findings.find((f) => f.kind === "c2pa-manifest")!.severity).toBe("provenance");
    expect(report.verdict).toBe("provenance");
  });
});

describe("Lightroom Remove tool with generative AI", () => {
  it("names the tool and tells how to avoid the marker", () => {
    const bytes = fixture("lightroom-remove.jpg");
    const c2pa = audit(bytes).findings.find((f) => f.kind === "c2pa-manifest")!;
    expect(c2pa.generative).toBe(true);
    expect(c2pa.tool).toBe("Adobe Lightroom Classic");
    expect(c2pa.detail).toContain("Adobe Remove Object");
    expect(c2pa.detail).toContain("Lightroom : l'outil Supprimer");
    expect(c2pa.detail).not.toMatch(/Mediaitemplates|inconnu/);
    const result = clean(bytes, "targeted");
    expect(result.after.verdict).toBe("clean");
    expect(result.imageDataIdentical).toBe(true);
  });
});

describe("causes in plain words", () => {
  it("names the Lightroom Remove tool once, with a fix", () => {
    const causes = audit(fixture("lightroom-remove.jpg")).causes;
    expect(causes.map((c) => c.id)).toEqual(["lightroom-remove-genai"]);
    expect(causes[0]!.fix).toContain("Lightroom");
    expect(causes[0]!.evidence).toContain("Écrit par Lightroom Classic");
  });

  it("explains a generator file and a plain Content Credentials file", () => {
    expect(audit(fixture("sd.png")).causes.map((c) => c.id)).toContain("generator-parameters");
    const adobe = audit(fixture("adobe-20220124-CA.jpg")).causes;
    expect(adobe.map((c) => c.level)).not.toContain("generative");
  });

  it("gives no cause for a clean file, and describes every block", () => {
    const report = audit(fixture("base.jpg"));
    expect(report.causes).toEqual([]);
    for (const block of report.layout) expect(block.title && block.about).toBeTruthy();
  });

  it("links the C2PA block to its finding", () => {
    const report = audit(fixture("full.jpg"));
    const c2pa = report.layout.find((b) => b.label === "C2PA")!;
    expect(c2pa.findings!.map((i) => report.findings[i]!.kind)).toContain("c2pa-manifest");
    expect(report.causes[0]!.level).toBe("generative");
  });
});

describe("credits", () => {
  it("reads the copyright that targeted mode keeps", () => {
    const report = audit(fixture("full.jpg"));
    expect(report.credits.copyright).toBeTruthy();
    expect(clean(fixture("full.jpg"), "targeted").after.credits.copyright).toBe(report.credits.copyright);
  });
});

describe("EXIF text", () => {
  it("reads a UTF-8 copyright sign", () => {
    const report = audit(fixture("full.jpg"));
    expect(report.credits.copyright).not.toContain("Â");
  });
});
