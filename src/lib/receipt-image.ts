import type { ReceiptAttachment } from "../types";
export interface ImageEdits {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  mode: "original" | "grayscale" | "contrast" | "threshold";
}
export const defaultEdits: ImageEdits = {
  x: 0,
  y: 0,
  width: 100,
  height: 100,
  rotation: 0,
  mode: "original",
};
export function cropGeometry(width: number, height: number, edits: ImageEdits) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1 ||
    width * height > 50_000_000
  )
    throw new Error("Choose an image below 50 megapixels.");
  if (
    ![edits.x, edits.y, edits.width, edits.height].every(Number.isFinite) ||
    edits.x < 0 ||
    edits.y < 0 ||
    edits.width < 1 ||
    edits.height < 1 ||
    edits.x + edits.width > 100 ||
    edits.y + edits.height > 100 ||
    ![0, 90, 180, 270].includes(edits.rotation) ||
    !["original", "grayscale", "contrast", "threshold"].includes(edits.mode)
  )
    throw new Error("Choose a crop inside the image and a supported rotation.");
  const sx = Math.floor((width * edits.x) / 100),
    sy = Math.floor((height * edits.y) / 100),
    sw = Math.max(1, Math.floor((width * edits.width) / 100)),
    sh = Math.max(1, Math.floor((height * edits.height) / 100));
  return {
    sx,
    sy,
    sw,
    sh,
    outputWidth: edits.rotation % 180 ? sh : sw,
    outputHeight: edits.rotation % 180 ? sw : sh,
  };
}
export function preprocessPixels(
  pixels: Uint8ClampedArray,
  mode: ImageEdits["mode"],
) {
  const output = new Uint8ClampedArray(pixels);
  if (mode === "original") return output;
  for (let i = 0; i < output.length; i += 4) {
    let gray =
      0.299 * output[i] + 0.587 * output[i + 1] + 0.114 * output[i + 2];
    if (mode === "contrast") gray = (gray - 128) * 1.6 + 128;
    else if (mode === "threshold") gray = gray >= 160 ? 255 : 0;
    output[i] = output[i + 1] = output[i + 2] = gray;
  }
  return output;
}
export function loadReceiptImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(
        new Error(
          "This image could not be decoded. Choose a valid JPEG, PNG or WebP image.",
        ),
      );
    image.src = src;
  });
}
function attachment(dataUrl: string, name: string): ReceiptAttachment {
  const encoded = dataUrl.split(",")[1],
    size = atob(encoded).length;
  if (size > 2 * 1024 * 1024)
    throw new Error("The edited image is too large. Crop it further.");
  return {
    id: crypto.randomUUID(),
    name: name.replace(/\.[^.]+$/, "").slice(0, 140) + ".jpg",
    type: "image/jpeg",
    dataUrl,
    size,
  };
}
export async function editReceiptImage(
  source: string,
  edits: ImageEdits,
  name: string,
) {
  const image = await loadReceiptImage(source),
    g = cropGeometry(image.naturalWidth, image.naturalHeight, edits),
    canvas = document.createElement("canvas");
  const scale = Math.min(1, 2600 / Math.max(g.outputWidth, g.outputHeight));
  canvas.width = Math.max(1, Math.round(g.outputWidth * scale));
  canvas.height = Math.max(1, Math.round(g.outputHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Image editing is unavailable in this browser.");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((edits.rotation * Math.PI) / 180);
  ctx.drawImage(
    image,
    g.sx,
    g.sy,
    g.sw,
    g.sh,
    (-g.sw * scale) / 2,
    (-g.sh * scale) / 2,
    g.sw * scale,
    g.sh * scale,
  );
  if (edits.mode !== "original") {
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    frame.data.set(preprocessPixels(frame.data, edits.mode));
    ctx.putImageData(frame, 0, 0);
  }
  for (const quality of [0.92, 0.82, 0.7, 0.55]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (atob(data.split(",")[1]).length <= 2 * 1024 * 1024)
      return attachment(data, name);
  }
  throw new Error(
    "The image is too large after optimization. Choose a smaller photo or crop it further.",
  );
}
export async function importReceiptImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error(
      "Scan a JPEG, PNG or WebP image. Existing PDF attachments remain available for preview and download.",
    );
  if (file.size <= 0 || file.size > 12 * 1024 * 1024)
    throw new Error("Choose an image between 1 byte and 12 MB.");
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The photo could not be read."));
    reader.readAsDataURL(file);
  });
  if (file.size <= 2 * 1024 * 1024) {
    const image = await loadReceiptImage(src);
    cropGeometry(image.naturalWidth, image.naturalHeight, defaultEdits);
    return {
      id: crypto.randomUUID(),
      name: file.name.slice(0, 160) || "receipt.jpg",
      type: file.type as ReceiptAttachment["type"],
      dataUrl: src,
      size: file.size,
    };
  }
  return editReceiptImage(src, defaultEdits, file.name + "-optimized");
}
