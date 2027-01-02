import { expect, it, vi, afterEach } from "vitest";
import {
  loadTesseract,
  recognizeReceipt,
  ocrAssets,
  type TesseractEngine,
  type OcrWorker,
} from "./receipt-ocr";
const image = "data:image/png;base64,aGVsbG8=";
afterEach(() => {
  delete window.Tesseract;
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.head.querySelectorAll("script").forEach((s) => s.remove());
});
it("passes only a local image to the real Tesseract API contract with pinned assets and actual progress", async () => {
  const terminate = vi.fn().mockResolvedValue(undefined),
    recognize = vi
      .fn()
      .mockResolvedValue({ data: { text: "REAL RESULT", confidence: 87 } }),
    createWorker = vi.fn(
      async (
        _language: string,
        _oem: number,
        options: Parameters<TesseractEngine["createWorker"]>[2],
      ) => {
        options.logger({ status: "recognizing text", progress: 0.42 });
        return { recognize, terminate };
      },
    );
  window.Tesseract = { createWorker };
  const progress = vi.fn();
  expect(
    await recognizeReceipt(image, progress, new AbortController().signal),
  ).toEqual({ text: "REAL RESULT", confidence: 87 });
  expect(createWorker).toHaveBeenCalledWith(
    "eng",
    1,
    expect.objectContaining({
      workerPath: ocrAssets.worker,
      corePath: ocrAssets.core,
      langPath: ocrAssets.language,
    }),
  );
  expect(recognize).toHaveBeenCalledWith(image);
  expect(progress).toHaveBeenCalledWith({
    status: "recognizing text",
    progress: 0.42,
  });
  expect(terminate).toHaveBeenCalledOnce();
});
it("rejects remote image URLs and blank text without fabricating a receipt", async () => {
  const terminate = vi.fn().mockResolvedValue(undefined);
  window.Tesseract = {
    createWorker: vi.fn().mockResolvedValue({
      terminate,
      recognize: vi
        .fn()
        .mockResolvedValue({ data: { text: " ", confidence: 0 } }),
    }),
  };
  await expect(
    recognizeReceipt(
      "https://example.com/receipt.jpg",
      vi.fn(),
      new AbortController().signal,
    ),
  ).rejects.toThrow("local receipt image");
  await expect(
    recognizeReceipt(image, vi.fn(), new AbortController().signal),
  ).rejects.toThrow("No text detected");
  expect(terminate).toHaveBeenCalledOnce();
});
it("terminates a running scan immediately on cancellation", async () => {
  const terminate = vi.fn().mockResolvedValue(undefined),
    started = vi.fn();
  window.Tesseract = {
    createWorker: vi.fn().mockResolvedValue({
      terminate,
      recognize: () => {
        started();
        return new Promise(() => {});
      },
    }),
  };
  const controller = new AbortController(),
    task = recognizeReceipt(image, vi.fn(), controller.signal);
  await vi.waitFor(() => expect(started).toHaveBeenCalled());
  controller.abort();
  await expect(task).rejects.toMatchObject({ name: "AbortError" });
  expect(terminate).toHaveBeenCalledOnce();
});
it("cleans up a worker that finishes initializing after cancellation", async () => {
  let finish!: (worker: OcrWorker) => void;
  const called = vi.fn(),
    terminate = vi.fn().mockResolvedValue(undefined);
  window.Tesseract = {
    createWorker: () => {
      called();
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
  };
  const controller = new AbortController(),
    task = recognizeReceipt(image, vi.fn(), controller.signal);
  await vi.waitFor(() => expect(called).toHaveBeenCalled());
  controller.abort();
  await expect(task).rejects.toMatchObject({ name: "AbortError" });
  finish({ terminate, recognize: vi.fn() });
  await vi.waitFor(() => expect(terminate).toHaveBeenCalledOnce());
});
it("times out stalled OCR and releases its worker", async () => {
  vi.useFakeTimers();
  const terminate = vi.fn().mockResolvedValue(undefined);
  window.Tesseract = {
    createWorker: vi
      .fn()
      .mockResolvedValue({ terminate, recognize: () => new Promise(() => {}) }),
  };
  const task = recognizeReceipt(image, vi.fn(), new AbortController().signal),
    assertion = expect(task).rejects.toThrow("timed out");
  await vi.advanceTimersByTimeAsync(180001);
  await assertion;
  expect(terminate).toHaveBeenCalledOnce();
});
it("surfaces engine initialization and recognition failures", async () => {
  window.Tesseract = {
    createWorker: vi.fn().mockRejectedValue(new Error("WASM unavailable")),
  };
  await expect(
    recognizeReceipt(image, vi.fn(), new AbortController().signal),
  ).rejects.toThrow("WASM unavailable");
  const terminate = vi.fn().mockResolvedValue(undefined);
  window.Tesseract = {
    createWorker: vi.fn().mockResolvedValue({
      terminate,
      recognize: vi.fn().mockRejectedValue(new Error("Cannot decode image")),
    }),
  };
  await expect(
    recognizeReceipt(image, vi.fn(), new AbortController().signal),
  ).rejects.toThrow("Cannot decode");
  expect(terminate).toHaveBeenCalledOnce();
});
it("loads the pinned browser library, reports load errors and permits retry", async () => {
  const first = loadTesseract();
  const script = document.head.querySelector("script")!;
  expect(script.src).toContain("tesseract.js@6.0.1");
  const rejected = expect(first).rejects.toThrow("could not load");
  script.dispatchEvent(new Event("error"));
  await rejected;
  const second = loadTesseract(),
    next = document.head.querySelector("script")!;
  window.Tesseract = { createWorker: vi.fn() } as TesseractEngine;
  next.dispatchEvent(new Event("load"));
  expect(await second).toBe(window.Tesseract);
});
