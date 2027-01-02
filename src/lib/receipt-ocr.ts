export interface OcrProgress {
  status: string;
  progress: number;
}
export interface OcrWorker {
  recognize: (
    image: string,
  ) => Promise<{ data: { text: string; confidence: number } }>;
  terminate: () => Promise<unknown>;
}
export interface TesseractEngine {
  createWorker: (
    language: string,
    oem: number,
    options: {
      workerPath: string;
      corePath: string;
      langPath: string;
      logger: (event: OcrProgress) => void;
      errorHandler: (error: unknown) => void;
    },
  ) => Promise<OcrWorker>;
}
declare global {
  interface Window {
    Tesseract?: TesseractEngine;
  }
}
const base = import.meta.env.VITE_OCR_ASSET_BASE?.replace(/\/$/, "");
export const ocrAssets = {
  script: base
    ? `${base}/tesseract.min.js`
    : "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js",
  worker: base
    ? `${base}/worker.min.js`
    : "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js",
  core: base
    ? `${base}/core`
    : "https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0",
  language: base
    ? `${base}/lang`
    : "https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int",
};
let loading: Promise<TesseractEngine> | undefined;
export function loadTesseract(): Promise<TesseractEngine> {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (loading) return loading;
  loading = new Promise<TesseractEngine>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = ocrAssets.script;
    script.async = true;
    script.crossOrigin = "anonymous";
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      loading = undefined;
      reject(
        new Error(
          "The OCR engine could not load. Check your connection or self-hosted OCR assets, then retry. Receipt images are not uploaded.",
        ),
      );
    };
    const timer = setTimeout(fail, 30000);
    script.onload = () => {
      if (!window.Tesseract) {
        fail();
        return;
      }
      clearTimeout(timer);
      resolve(window.Tesseract);
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}
export async function recognizeReceipt(
  image: string,
  onProgress: (value: OcrProgress) => void,
  signal: AbortSignal,
): Promise<{ text: string; confidence: number }> {
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image))
    throw new Error("OCR requires a local receipt image.");
  let worker: OcrWorker | undefined,
    stopped = false;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      if (worker) void worker.terminate().catch(() => {});
    };
    const fail = (error: unknown) => {
      if (stopped) return;
      stopped = true;
      cleanup();
      reject(
        error instanceof Error || error instanceof DOMException
          ? error
          : new Error(
              "OCR failed. Try a sharper crop or enter the details manually.",
            ),
      );
    };
    const cancel = () =>
      fail(new DOMException("Receipt scan cancelled.", "AbortError"));
    const timer = setTimeout(
      () =>
        fail(
          new Error(
            "OCR timed out. Try a smaller, sharper image and scan again.",
          ),
        ),
      180000,
    );
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) {
      cancel();
      return;
    }
    void (async () => {
      try {
        onProgress({ status: "Loading local OCR engine", progress: 0 });
        const engine = await loadTesseract();
        if (stopped) return;
        const created = await engine.createWorker("eng", 1, {
          workerPath: ocrAssets.worker,
          corePath: ocrAssets.core,
          langPath: ocrAssets.language,
          logger: (event) => {
            if (!stopped)
              onProgress({
                status: event.status,
                progress: Math.min(1, Math.max(0, event.progress || 0)),
              });
          },
          errorHandler: fail,
        });
        worker = created;
        if (stopped) {
          await worker.terminate();
          return;
        }
        const result = await worker.recognize(image);
        if (stopped) return;
        const { text, confidence } = result.data;
        if (typeof text !== "string" || !Number.isFinite(confidence))
          throw new Error("The OCR engine returned an unreadable result.");
        if (!text.trim())
          throw new Error(
            "No text detected. Rotate or crop the receipt, improve the lighting, or enter details manually.",
          );
        stopped = true;
        cleanup();
        resolve({
          text: text.slice(0, 100000),
          confidence: Math.min(100, Math.max(0, confidence)),
        });
      } catch (error) {
        fail(error);
      }
    })();
  });
}
