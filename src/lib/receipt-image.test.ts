import { expect, it, vi, afterEach } from "vitest";
import {
  cropGeometry,
  defaultEdits,
  preprocessPixels,
  editReceiptImage,
  importReceiptImage,
} from "./receipt-image";
afterEach(() => vi.restoreAllMocks());
it("computes crop coordinates and quarter-turn dimensions without mutating controls", () => {
  const e = {
    ...defaultEdits,
    x: 10,
    y: 20,
    width: 60,
    height: 70,
    rotation: 90,
  };
  expect(cropGeometry(1000, 2000, e)).toEqual({
    sx: 100,
    sy: 400,
    sw: 600,
    sh: 1400,
    outputWidth: 1400,
    outputHeight: 600,
  });
  expect(e.rotation).toBe(90);
});
it.each([
  { x: -1 },
  { width: 0 },
  { x: 90, width: 11 },
  { height: 101 },
  { rotation: 45 },
  { mode: "fake" },
])("rejects invalid editing coordinates %j", (patch) => {
  expect(() =>
    cropGeometry(1000, 2000, {
      ...defaultEdits,
      ...patch,
    } as typeof defaultEdits),
  ).toThrow();
});
it("guards image memory and applies real grayscale, contrast and threshold math", () => {
  expect(() => cropGeometry(10000, 10000, defaultEdits)).toThrow(
    "50 megapixels",
  );
  const source = new Uint8ClampedArray([255, 0, 0, 255, 220, 220, 220, 255]);
  expect([...preprocessPixels(source, "grayscale")]).toEqual([
    76, 76, 76, 255, 220, 220, 220, 255,
  ]);
  expect([...preprocessPixels(source, "threshold")]).toEqual([
    0, 0, 0, 255, 255, 255, 255, 255,
  ]);
  expect(preprocessPixels(source, "contrast")[4]).toBe(255);
  expect(source[0]).toBe(255);
  expect(preprocessPixels(source, "original")).not.toBe(source);
});
it("rejects unsupported, empty and oversized scanner files", async () => {
  await expect(
    importReceiptImage(new File(["x"], "a.pdf", { type: "application/pdf" })),
  ).rejects.toThrow("JPEG");
  await expect(
    importReceiptImage(new File([], "a.png", { type: "image/png" })),
  ).rejects.toThrow("12 MB");
  const file = new File(["x"], "a.png", { type: "image/png" });
  Object.defineProperty(file, "size", { value: 13 * 1024 * 1024 });
  await expect(importReceiptImage(file)).rejects.toThrow("12 MB");
});
it("draws, rotates, preprocesses and serializes via the real canvas API contract", async () => {
  class FakeImage {
    naturalWidth = 1000;
    naturalHeight = 2000;
    onload?: () => void;
    set src(_v: string) {
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal("Image", FakeImage);
  const ctx = {
    fillStyle: "",
    fillRect: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({
      data: new Uint8ClampedArray([255, 0, 0, 255]),
    })),
    putImageData: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
    "data:image/jpeg;base64,aGVsbG8=",
  );
  const result = await editReceiptImage(
    "data:image/png;base64,aGVsbG8=",
    { ...defaultEdits, rotation: 90, mode: "grayscale" },
    "bill.png",
  );
  expect(ctx.rotate).toHaveBeenCalledWith(Math.PI / 2);
  expect(ctx.putImageData).toHaveBeenCalled();
  expect(result).toMatchObject({
    type: "image/jpeg",
    size: 5,
    name: "bill.jpg",
  });
  vi.unstubAllGlobals();
});
