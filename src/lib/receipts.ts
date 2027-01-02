import type { ReceiptAttachment } from "../types";
import { validateReceipts } from "./expense-engine";
export async function readReceipt(file: File): Promise<ReceiptAttachment> {
  if (
    !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(
      file.type,
    )
  )
    throw new Error("Choose a JPEG, PNG, WebP image or PDF receipt.");
  if (file.size <= 0 || file.size > 2 * 1024 * 1024)
    throw new Error("Choose a receipt between 1 byte and 2 MB.");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The receipt could not be read."));
    reader.readAsDataURL(file);
  });
  const receipt: ReceiptAttachment = {
    id: crypto.randomUUID(),
    name: file.name.slice(0, 160),
    type: file.type as ReceiptAttachment["type"],
    size: file.size,
    dataUrl,
  };
  validateReceipts([receipt]);
  return receipt;
}
export function downloadReceipt(receipt: ReceiptAttachment) {
  validateReceipts([receipt]);
  const bytes = Uint8Array.from(atob(receipt.dataUrl.split(",")[1]), (char) =>
    char.charCodeAt(0),
  );
  const url = URL.createObjectURL(new Blob([bytes], { type: receipt.type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = receipt.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
