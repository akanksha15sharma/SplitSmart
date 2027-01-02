import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
  cleanup,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import ReceiptManager from "./ReceiptManager";
import { useStore } from "../../store/useStore";
import * as db from "../../lib/db";
import * as images from "../../lib/receipt-image";
import * as ocr from "../../lib/receipt-ocr";
import * as receipts from "../../lib/receipts";
import { receiptFixture, receiptText } from "../../test/receiptFixture";
import { legacyFixture } from "../../test/legacyFixture";
import type { AppData } from "../../types";
vi.mock("../../lib/receipt-image", async (importOriginal) => ({
  ...(await importOriginal<typeof images>()),
  importReceiptImage: vi.fn(),
  editReceiptImage: vi.fn(),
}));
vi.mock("../../lib/receipt-ocr", () => ({ recognizeReceipt: vi.fn() }));
vi.mock("../../lib/receipts", async (importOriginal) => ({
  ...(await importOriginal<typeof receipts>()),
  downloadReceipt: vi.fn(),
}));
async function load(
  data: AppData = { ...legacyFixture, receiptLibrary: [receiptFixture] },
) {
  await db.writeData(data);
  useStore.setState({
    ready: false,
    loadError: false,
    error: "",
    receiptLibrary: undefined,
  });
  await useStore.getState().init();
}
const open = (onViewExpense = vi.fn()) =>
  render(
    <MemoryRouter>
      <ReceiptManager onViewExpense={onViewExpense} />
    </MemoryRouter>,
  );
beforeEach(async () => {
  await load();
  vi.mocked(images.importReceiptImage).mockResolvedValue(
    receiptFixture.original,
  );
  vi.mocked(images.editReceiptImage).mockResolvedValue({
    ...receiptFixture.original,
    name: "prepared.jpg",
  });
  vi.mocked(ocr.recognizeReceipt).mockImplementation(async (_src, progress) => {
    progress({ status: "recognizing text", progress: 0.6 });
    return { text: receiptText, confidence: 91 };
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
it("provides genuine camera/file inputs, searches and sorts saved receipts and downloads originals", () => {
  open();
  expect(screen.getByLabelText("Capture receipt photo")).toHaveAttribute(
    "capture",
    "environment",
  );
  expect(
    screen.getByRole("heading", { name: "CORNER CAFE" }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search receipts"), {
    target: { value: "sandwich" },
  });
  expect(
    screen.getByRole("heading", { name: "CORNER CAFE" }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search receipts"), {
    target: { value: "missing" },
  });
  expect(
    screen.getByText("No receipts match your filters"),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Clear receipt filters" }),
  );
  fireEvent.change(screen.getByLabelText("Sort receipts"), {
    target: { value: "amount" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Download receipt.png" }));
  expect(receipts.downloadReceipt).toHaveBeenCalledWith(
    receiptFixture.original,
  );
});
it("imports a new image, scans through OCR, corrects values and explicitly saves reviewed data", async () => {
  await load(legacyFixture);
  open();
  fireEvent.change(screen.getByLabelText("Upload receipt image"), {
    target: { files: [new File(["x"], "photo.png", { type: "image/png" })] },
  });
  const dialog = await screen.findByRole("dialog", {
    name: "Review your receipt",
  });
  expect(
    within(dialog).getByRole("button", { name: "Save reviewed receipt" }),
  ).toBeDisabled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Scan receipt" }));
  await waitFor(() =>
    expect(within(dialog).getByLabelText("Merchant")).toHaveValue(
      "CORNER CAFE",
    ),
  );
  expect(ocr.recognizeReceipt).toHaveBeenCalledWith(
    receiptFixture.original.dataUrl,
    expect.any(Function),
    expect.any(AbortSignal),
  );
  fireEvent.change(within(dialog).getByLabelText("Merchant"), {
    target: { value: "Reviewed café" },
  });
  fireEvent.click(
    within(dialog).getByLabelText(
      "I checked the image and reviewed the information being saved.",
    ),
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Save reviewed receipt" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await db.readData())!.receiptLibrary![0].details.merchant).toBe(
    "Reviewed café",
  );
  expect((await db.readData())!.expenses).toEqual(legacyFixture.expenses);
});
it("keeps originals, applies rotation and preprocessing, resets edits and confirms discarding unsaved review", async () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "Preview receipt.png" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Rotate clockwise · 0°" }),
  );
  fireEvent.change(within(dialog).getByLabelText("Image enhancement"), {
    target: { value: "threshold" },
  });
  fireEvent.change(within(dialog).getByLabelText("Left edge: 0%"), {
    target: { value: "10" },
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Apply image edits" }),
  );
  await waitFor(() =>
    expect(images.editReceiptImage).toHaveBeenCalledWith(
      receiptFixture.original.dataUrl,
      expect.objectContaining({
        x: 10,
        width: 90,
        rotation: 90,
        mode: "threshold",
      }),
      receiptFixture.original.name,
    ),
  );
  await within(dialog).findByRole("button", {
    name: "Download prepared image",
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Reset image edits" }),
  );
  expect(
    within(dialog).queryByRole("button", { name: "Download prepared image" }),
  ).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
  const confirmation = screen.getByRole("dialog", {
    name: "Close receipt review?",
  });
  fireEvent.click(
    within(confirmation).getByRole("button", { name: "Discard unsaved edits" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await db.readData())!.receiptLibrary![0]).toEqual(receiptFixture);
});
it("detects an exact duplicate import and opens its original record", async () => {
  open();
  fireEvent.change(screen.getByLabelText("Capture receipt photo"), {
    target: { files: [new File(["x"], "camera.png", { type: "image/png" })] },
  });
  await screen.findByRole("dialog");
  expect(
    screen.getByText(/This exact receipt is already in your library/),
  ).toBeInTheDocument();
  expect((await db.readData())!.receiptLibrary).toHaveLength(1);
});
it("creates a real item-wise expense with reviewed discounts and prevents repeat conversion", async () => {
  const viewExpense = vi.fn();
  open(viewExpense);
  fireEvent.click(screen.getByRole("button", { name: "Convert to expense" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByLabelText("Sarah"));
  fireEvent.click(within(dialog).getByLabelText("Mike"));
  fireEvent.change(within(dialog).getByLabelText("Split method"), {
    target: { value: "items" },
  });
  const coffee = within(dialog).getByRole("group", { name: "Coffee · $4.00" }),
    sandwich = within(dialog).getByRole("group", { name: "Sandwich · $6.00" });
  fireEvent.click(within(coffee).getByLabelText("You"));
  fireEvent.click(within(sandwich).getByLabelText("Alex"));
  expect(
    within(dialog).getByLabelText("Receipt split preview"),
  ).toHaveTextContent("$3.60");
  expect(
    within(dialog).getByLabelText("Receipt split preview"),
  ).toHaveTextContent("$5.40");
  fireEvent.click(
    within(dialog).getByLabelText(
      "I verified the receipt total, date, payer and participant shares.",
    ),
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm & create expense" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  const saved = (await db.readData())!;
  expect(saved.expenses[0]).toMatchObject({
    sourceReceiptId: "scan-one",
    amount: 9,
    split: { method: "items" },
  });
  expect(
    screen.queryByRole("button", { name: "Convert to expense" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Open CORNER CAFE" }));
  expect(viewExpense).toHaveBeenCalledWith(
    expect.objectContaining({ sourceReceiptId: "scan-one" }),
  );
});
it("shows actionable OCR errors and cancels a running scan without saving invented data", async () => {
  vi.mocked(ocr.recognizeReceipt).mockRejectedValueOnce(
    new Error("No text detected. Try a sharper crop."),
  );
  open();
  fireEvent.click(screen.getByRole("button", { name: "Review receipt" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Rescan image" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "No text detected",
  );
  expect((await db.readData())!.receiptLibrary![0].rawText).toBe(receiptText);
  vi.mocked(ocr.recognizeReceipt).mockImplementation(
    (_image, progress, signal) =>
      new Promise((_resolve, reject) => {
        progress({ status: "recognizing text", progress: 0.5 });
        signal.addEventListener("abort", () =>
          reject(new DOMException("Cancelled", "AbortError")),
        );
      }),
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Rescan image" }));
  const cancel = await within(dialog).findByRole("button", {
    name: "Cancel scan",
  });
  expect(within(dialog).getByRole("progressbar")).toHaveAttribute(
    "value",
    "0.5",
  );
  fireEvent.click(cancel);
  await waitFor(() =>
    expect(
      within(dialog).queryByRole("button", { name: "Cancel scan" }),
    ).not.toBeInTheDocument(),
  );
  expect(within(dialog).getByText(/Scan cancelled/)).toBeInTheDocument();
});
it("confirms deletion of an unlinked receipt and handles failed persistence", async () => {
  open();
  fireEvent.click(
    screen.getByRole("button", { name: "Delete receipt receipt.png" }),
  );
  const dialog = screen.getByRole("dialog");
  vi.spyOn(db, "updateData").mockRejectedValueOnce(
    new Error("Storage unavailable"),
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Delete unlinked receipt" }),
  );
  await waitFor(() =>
    expect(
      within(dialog).getByRole("button", { name: "Delete unlinked receipt" }),
    ).toBeEnabled(),
  );
  expect(screen.getByText("Storage unavailable")).toBeInTheDocument();
  expect((await db.readData())!.receiptLibrary).toHaveLength(1);
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Delete unlinked receipt" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await db.readData())!.receiptLibrary).toEqual([]);
});
it("preserves existing PDF attachments and disables unsupported OCR", async () => {
  await load({
    ...legacyFixture,
    expenses: [
      {
        ...legacyFixture.expenses[0],
        receipts: [
          {
            ...receiptFixture.original,
            type: "application/pdf",
            dataUrl: "data:application/pdf;base64,aGVsbG8=",
          },
        ],
      },
    ],
  });
  open();
  fireEvent.click(screen.getByRole("button", { name: "Review receipt" }));
  expect(screen.getByRole("button", { name: "Scan receipt" })).toBeDisabled();
  expect(
    screen.getByText("PDF receipt · preserved attachment"),
  ).toBeInTheDocument();
  expect((await db.readData())!.expenses).toHaveLength(1);
});
it("shows import failures without creating library records", async () => {
  vi.mocked(images.importReceiptImage).mockRejectedValueOnce(
    new Error("This image could not be decoded."),
  );
  open();
  fireEvent.change(screen.getByLabelText("Upload receipt image"), {
    target: { files: [new File(["x"], "bad.png", { type: "image/png" })] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "could not be decoded",
  );
  expect((await db.readData())!.receiptLibrary).toHaveLength(1);
});
