import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
  cleanup,
} from "@testing-library/react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ExpenseForm } from "./ExpenseForm";
import { useStore } from "../../store/useStore";
import { legacyFixture } from "../../test/legacyFixture";
import { readData, writeData } from "../../lib/db";
import { expenseShare } from "../../lib/finance";
import { RecurringExpenses } from "./RecurringExpenses";
import { ReceiptAttachments } from "./ReceiptAttachments";
import App from "../../app/App";
import * as receipts from "../../lib/receipts";
import type { ReceiptAttachment } from "../../types";
beforeEach(async () => {
  await writeData(legacyFixture);
  useStore.setState({
    ...legacyFixture,
    profile: undefined,
    ready: true,
    loadError: false,
    error: "",
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
function twoPeople() {
  const participants = within(
    screen.getByRole("group", { name: "Split between" }),
  );
  fireEvent.click(participants.getByLabelText("Sarah"));
  fireEvent.click(participants.getByLabelText("Mike"));
}
it("previews and saves percentage splits with multiple payer contributions", async () => {
  const done = vi.fn();
  render(<ExpenseForm onDone={done} />);
  type("What was it for?", "Shared meal");
  type("Amount (USD)", "10");
  twoPeople();
  fireEvent.click(screen.getByLabelText("Multiple payers"));
  fireEvent.click(screen.getByLabelText("Payer Alex"));
  type("Paid by You (USD)", "4");
  type("Paid by Alex (USD)", "6");
  type("Split method", "percentage");
  type("Percentage for You", "25");
  type("Percentage for Alex", "75");
  const preview = screen.getByRole("region", { name: "Live split preview" });
  expect(within(preview).getByText("$2.50")).toBeInTheDocument();
  expect(within(preview).getByText("$7.50")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  const saved = (await readData())!.expenses[0];
  expect(saved.payers).toEqual([
    { memberId: "You", amount: 4 },
    { memberId: "Alex", amount: 6 },
  ]);
  expect(saved.split!.method).toBe("percentage");
  expect(expenseShare(saved, "You")).toBe(2.5);
});
it("reports invalid exact totals and supports switching to relative shares", async () => {
  const done = vi.fn();
  render(<ExpenseForm onDone={done} />);
  type("What was it for?", "Dinner");
  type("Amount (USD)", "10");
  twoPeople();
  type("Split method", "unequal");
  type("Amount for You", "1");
  type("Amount for Alex", "1");
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("add up");
  expect(done).not.toHaveBeenCalled();
  type("Split method", "shares");
  type("Shares for You", "2");
  type("Shares for Alex", "1");
  expect(screen.getByText("$6.67")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(expenseShare((await readData())!.expenses[0], "You")).toBe(6.67);
});
it("assigns individual bill items and proportional tax and tip", async () => {
  const done = vi.fn();
  render(<ExpenseForm onDone={done} />);
  type("What was it for?", "Itemized bill");
  type("Amount (USD)", "36");
  twoPeople();
  type("Split method", "items");
  fireEvent.click(screen.getByRole("button", { name: "Add bill item" }));
  type("Item 1 name", "Shared starter");
  type("Item 1 amount", "10");
  fireEvent.click(screen.getByRole("button", { name: "Add bill item" }));
  type("Item 2 name", "Alex’s main");
  type("Item 2 amount", "20");
  fireEvent.click(screen.getByLabelText("Item 2 shared by You"));
  type("Tax (USD)", "3");
  type("Tip (USD)", "3");
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  const saved = (await readData())!.expenses[0];
  expect(saved.split!.items).toHaveLength(2);
  expect(expenseShare(saved, "You")).toBe(6);
  expect(expenseShare(saved, "Alex")).toBe(30);
});
it("creates an independent duplicate draft and leaves the original record unchanged", async () => {
  const done = vi.fn();
  const original = {
    ...legacyFixture.expenses[0],
    notes: "Keep the details",
    recurring: {
      frequency: "monthly" as const,
      interval: 1,
      anchorDate: "2026-12-01",
      nextDate: "2027-01-01",
    },
  };
  await writeData({ ...legacyFixture, expenses: [original] });
  useStore.setState({ expenses: [original] });
  render(<ExpenseForm expense={original} duplicate onDone={done} />);
  expect(screen.getByLabelText("What was it for?")).toHaveValue(
    "Existing shared expense (copy)",
  );
  expect(screen.getByLabelText("Repeat this expense")).not.toBeChecked();
  expect(
    screen.queryByRole("button", { name: "Delete expense" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  const data = (await readData())!;
  expect(data.expenses).toHaveLength(2);
  expect(data.expenses.find((e) => e.id === original.id)).toEqual(original);
  expect(data.expenses[0].recurring).toBeUndefined();
  expect(data.expenses[0].notes).toBe(original.notes);
});
it("confirms a due recurring entry, advances dates, and pauses and resumes the schedule", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
  const original = {
    ...legacyFixture.expenses[0],
    recurring: {
      frequency: "monthly" as const,
      interval: 1,
      anchorDate: "2026-12-01",
      nextDate: "2027-01-01",
    },
  };
  await writeData({ ...legacyFixture, expenses: [original] });
  useStore.setState({ expenses: [original] });
  render(<RecurringExpenses onEdit={() => {}} onCreate={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Record occurrence" }));
  const dialog = screen.getByRole("dialog", {
    name: "Record this occurrence?",
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm occurrence" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await readData())!.expenses).toHaveLength(2);
  expect(screen.getByText("Next 2027-02-01")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Record occurrence" }),
  ).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  await screen.findByText("Paused");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Resume" })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Resume" }));
  await screen.findByText("Next 2027-02-01");
  expect(
    (await readData())!.expenses.find((e) => e.id === original.id)!.recurring!
      .paused,
  ).toBe(false);
});
it("selects, downloads and removes local receipts with an upload error state", async () => {
  const receipt: ReceiptAttachment = {
    id: "r",
    name: "bill.pdf",
    type: "application/pdf",
    size: 5,
    dataUrl: "data:application/pdf;base64,aGVsbG8=",
  };
  vi.spyOn(receipts, "readReceipt")
    .mockResolvedValueOnce(receipt)
    .mockRejectedValueOnce(new Error("Choose a supported receipt."));
  const download = vi
    .spyOn(receipts, "downloadReceipt")
    .mockImplementation(() => {});
  const change = vi.fn();
  const { rerender } = render(
    <ReceiptAttachments value={[]} onChange={change} />,
  );
  fireEvent.change(screen.getByLabelText("Attach receipt"), {
    target: {
      files: [new File(["hello"], "bill.pdf", { type: "application/pdf" })],
    },
  });
  await waitFor(() => expect(change).toHaveBeenCalledWith([receipt]));
  rerender(<ReceiptAttachments value={[receipt]} onChange={change} />);
  fireEvent.click(screen.getByRole("button", { name: "Download bill.pdf" }));
  expect(download).toHaveBeenCalledWith(receipt);
  fireEvent.click(screen.getByRole("button", { name: "Remove bill.pdf" }));
  expect(change).toHaveBeenCalledWith([]);
  fireEvent.change(screen.getByLabelText("Attach receipt"), {
    target: { files: [new File(["bad"], "bad.txt", { type: "text/plain" })] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "supported receipt",
  );
});
it("uses the ledger duplicate action and advanced filters in the routed application", async () => {
  await writeData({
    ...legacyFixture,
    profile: { name: "River", createdAt: "2027-01-01" },
  });
  useStore.setState({ ready: false, profile: undefined });
  render(
    <MemoryRouter initialEntries={["/expenses"]}>
      <App />
    </MemoryRouter>,
  );
  await screen.findByRole("button", {
    name: "Duplicate Existing shared expense",
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Duplicate Existing shared expense" }),
  );
  expect(
    screen.getByRole("dialog", { name: "Duplicate expense" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await readData())!.expenses).toHaveLength(2);
  fireEvent.click(screen.getByText("Advanced filters"));
  type("Minimum expense amount", "30");
  expect(
    screen.getByRole("heading", { name: "No expenses match these filters" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
  type("Search expenses", "copy");
  expect(
    screen.getByRole("button", { name: "Edit Existing shared expense (copy)" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Edit Existing shared expense" }),
  ).not.toBeInTheDocument();
  type("Sort expenses", "highest");
  expect(screen.getByLabelText("Sort expenses")).toHaveValue("highest");
}, 20000);

it("persists notes and an actual local receipt together with an expense", async () => {
  const done = vi.fn();
  render(<ExpenseForm onDone={done} />);
  type("What was it for?", "Receipt entry");
  type("Amount (USD)", "10");
  type("Notes (optional)", "Keep this with the bill");
  fireEvent.change(screen.getByLabelText("Attach receipt"), {
    target: {
      files: [new File(["hello"], "bill.pdf", { type: "application/pdf" })],
    },
  });
  await screen.findByText("bill.pdf");
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  const entry = (await readData())!.expenses[0];
  expect(entry.notes).toBe("Keep this with the bill");
  expect(entry.receipts![0]).toMatchObject({
    name: "bill.pdf",
    size: 5,
    type: "application/pdf",
    dataUrl: "data:application/pdf;base64,aGVsbG8=",
  });
});

it("derives the bill total from entered items and creates a reviewed monthly schedule", async () => {
  const done = vi.fn();
  render(<ExpenseForm onDone={done} />);
  type("What was it for?", "Recurring bill");
  type("Date", "2027-01-31");
  twoPeople();
  type("Split method", "items");
  fireEvent.click(screen.getByRole("button", { name: "Add bill item" }));
  type("Item 1 name", "Shared item");
  type("Item 1 amount", "10");
  type("Tax (USD)", "1");
  type("Tip (USD)", "2");
  fireEvent.click(screen.getByRole("button", { name: "Use bill total" }));
  expect(screen.getByRole("spinbutton", { name: "Amount (USD)" })).toHaveValue(
    13,
  );
  fireEvent.click(screen.getByLabelText("Repeat this expense"));
  expect(screen.getByLabelText("Next occurrence")).toHaveValue("2027-02-28");
  type("End date (optional)", "2027-12-31");
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect((await readData())!.expenses[0].recurring).toMatchObject({
    frequency: "monthly",
    interval: 1,
    nextDate: "2027-02-28",
    anchorDate: "2027-01-31",
    endDate: "2027-12-31",
  });
});

it("starts new expenses in an active group even when history is filtered to an archived one", async () => {
  const archived = {
      ...legacyFixture.groups[0],
      archivedAt: "2027-01-01T00:00:00Z",
    },
    active = { ...legacyFixture.groups[0], id: "active", name: "Active group" };
  await writeData({ ...legacyFixture, groups: [archived, active] });
  useStore.setState({ groups: [archived, active] });
  render(<ExpenseForm initialGroup={archived.id} onDone={() => {}} />);
  expect(screen.getByLabelText("Group")).toHaveValue("active");
  expect(
    screen.getByRole("button", { name: "Add expense" }),
  ).toBeInTheDocument();
});
