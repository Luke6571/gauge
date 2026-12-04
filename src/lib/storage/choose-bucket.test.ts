import { describe, expect, it } from "vitest";
import { chooseBucket, StorageFullError, UploadRejectedError, validateUpload } from "./choose-bucket";

const MB = 1024 ** 2;
const GB = 1024 ** 3;
const empty = { supabase: 0, r2: 0, b2: 0 };

describe("chooseBucket", () => {
  it("puts a 1 MB image in Supabase storage", () => {
    expect(chooseBucket({ size: 1 * MB, mime: "image/png" }, empty)).toBe("supabase");
  });
  it("puts a 3 MB image in R2", () => {
    expect(chooseBucket({ size: 3 * MB, mime: "image/png" }, empty)).toBe("r2");
  });
  it("overflows a 50 MB PDF to B2 when R2 is nearly full", () => {
    expect(chooseBucket({ size: 50 * MB, mime: "application/pdf" }, { ...empty, r2: 9.48 * GB })).toBe("b2");
  });
  it("throws StorageFullError naming both buckets when both are full", () => {
    const usage = { ...empty, r2: 9.48 * GB, b2: 9.49 * GB };
    expect(() => chooseBucket({ size: 50 * MB, mime: "application/pdf" }, usage)).toThrow(StorageFullError);
    expect(() => chooseBucket({ size: 50 * MB, mime: "application/pdf" }, usage)).toThrow(/R2.*B2/);
  });
  it("sends a small PDF to R2, not Supabase", () => {
    expect(chooseBucket({ size: 1 * MB, mime: "application/pdf" }, empty)).toBe("r2");
  });
});

describe("validateUpload", () => {
  it("rejects zip files", () => {
    expect(() => validateUpload({ size: MB, mime: "application/zip" })).toThrow(UploadRejectedError);
  });
  it("rejects a 201 MB PDF", () => {
    expect(() => validateUpload({ size: 201 * MB, mime: "application/pdf" })).toThrow(/200 MB/);
  });
  it("rejects empty files", () => {
    expect(() => validateUpload({ size: 0, mime: "application/pdf" })).toThrow(UploadRejectedError);
  });
  it("accepts a 150 MB PDF", () => {
    expect(() => validateUpload({ size: 150 * MB, mime: "application/pdf" })).not.toThrow();
  });
});
