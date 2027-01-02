import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
  cleanup,
} from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { SettlementCenter } from "./SettlementCenter";
import { SettlementForm } from "./SettlementForm";
import { useStore } from "../../store/useStore";
import * as db from "../../lib/db";
import { legacyFixture } from "../../test/legacyFixture";
import { emptyWorkspace } from "../../lib/workspace";
import type { AppData } from "../../types";
const load = async (data: AppData = legacyFixture) => {
  await db.writeData(data);
  useStore.setState({ ready: false, loadError: false, error: "" });
  await useStore.getState().init();
};
const open = () =>
  render(
    <MemoryRouter>
      <SettlementCenter onCreateGroup={vi.fn()} />
    </MemoryRouter>,
  );
beforeEach(async () => {
  await load({
    ...legacyFixture,
    profile: { name: "River", createdAt: "2027-01-01" },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("explores actual before-and-after graphs with keyboard member highlights", () => {
  open();
  expect(
    screen.getByRole("img", { name: "Before debt graph for Existing group" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("img", { name: "After debt graph for Existing group" }),
  ).toBeInTheDocument();
  const node = screen.getAllByRole("button", { name: /Highlight Sarah/ })[0];
  fireEvent.keyDown(node, { key: "Enter" });
  expect(node).toHaveClass("graph-node-selected");
  fireEvent.click(screen.getByRole("button", { name: "Reset highlight" }));
  expect(node).not.toHaveClass("graph-node-selected");
  expect(screen.getByLabelText("Your settlement summary")).toHaveTextContent(
    "$12.00",
  );
});
it("reviews and records a partial payment with a method and receipt", async () => {
  const url = vi.fn(() => "blob:receipt"),
    revoke = vi.fn();
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: url, revokeObjectURL: revoke }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  open();
  fireEvent.click(screen.getByRole("button", { name: "Settle up" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByLabelText("Partial payment"));
  fireEvent.change(within(dialog).getByLabelText("Payment amount (USD)"), {
    target: { value: "2.01" },
  });
  fireEvent.change(within(dialog).getByLabelText("Payment method"), {
    target: { value: "upi" },
  });
  fireEvent.change(
    within(dialog).getByLabelText("Payment reference (optional)"),
    { target: { value: "UPI-123" } },
  );
  fireEvent.change(within(dialog).getByLabelText("Payment note (optional)"), {
    target: { value: "First part" },
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Review payment" }),
  );
  const confirm = await within(dialog).findByRole("button", {
    name: "Confirm payment",
  });
  expect(within(dialog).getByText("$2.01")).toBeInTheDocument();
  expect(within(dialog).getByText("$3.99")).toBeInTheDocument();
  expect((await db.readData())!.settlements).toHaveLength(1);
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await db.readData())!.settlements[0]).toMatchObject({
    amount: 2.01,
    method: "upi",
    reference: "UPI-123",
    note: "First part",
  });
  fireEvent.click(screen.getByRole("button", { name: "Download receipt" }));
  expect(url).toHaveBeenCalledOnce();
  fireEvent.change(screen.getByLabelText("Filter payment method"), {
    target: { value: "cash" },
  });
  expect(
    screen.getByText("No payments match these filters"),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  fireEvent.change(screen.getByLabelText("Search settlement history"), {
    target: { value: "UPI-123" },
  });
  expect(screen.getByText("Reference: UPI-123")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Download receipt saved-settlement" }),
  ).not.toBeInTheDocument();
});
it("lets users edit review and blocks a stale confirmation after another saved payment", async () => {
  const done = vi.fn();
  render(
    <SettlementForm
      initialGroupId="saved-group"
      initialFrom="Sarah"
      initialTo="You"
      onDone={done}
    />,
  );
  fireEvent.change(screen.getByLabelText("Payment method"), {
    target: { value: "cash" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Review payment" }));
  await screen.findByRole("button", { name: "Confirm payment" });
  fireEvent.click(screen.getByRole("button", { name: "Edit payment" }));
  fireEvent.click(screen.getByLabelText("Partial payment"));
  fireEvent.change(screen.getByLabelText("Payment amount (USD)"), {
    target: { value: "1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Review payment" }));
  await screen.findByRole("button", { name: "Confirm payment" });
  await useStore.getState().settle({
    id: "other-tab",
    groupId: "saved-group",
    from: "Sarah",
    to: "You",
    amount: 1,
    date: "2027-01-01",
    method: "cash",
  });
  fireEvent.click(screen.getByRole("button", { name: "Confirm payment" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "balance has changed",
  );
  expect(done).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Refresh balances" }));
  await screen.findByRole("button", { name: "Review payment" });
  expect(screen.getByText(/Maximum for this pair: \$5.00/)).toBeInTheDocument();
});
it("keeps an opened suggested payment smaller than the available pair limit", async () => {
  render(
    <SettlementForm
      initialGroupId="saved-group"
      initialFrom="Sarah"
      initialTo="You"
      initialAmount={2}
      onDone={vi.fn()}
    />,
  );
  expect(screen.getByLabelText("Partial payment")).toBeChecked();
  expect(screen.getByLabelText("Payment amount (USD)")).toHaveValue(2);
});
it("shows storage errors without falsely confirming a payment", async () => {
  const done = vi.fn();
  render(<SettlementForm onDone={done} />);
  fireEvent.change(screen.getByLabelText("Payment method"), {
    target: { value: "cash" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Review payment" }));
  await screen.findByRole("button", { name: "Confirm payment" });
  vi.spyOn(db, "updateData").mockRejectedValueOnce(
    new Error("Storage is full"),
  );
  fireEvent.click(screen.getByRole("button", { name: "Confirm payment" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Storage is full");
  expect(done).not.toHaveBeenCalled();
  expect(useStore.getState().settlements).toHaveLength(1);
});
it("provides meaningful empty, settled, and invalid filter states", async () => {
  await load(emptyWorkspace());
  const view = open();
  expect(
    screen.getByRole("button", { name: "Create your first group" }),
  ).toBeInTheDocument();
  expect(screen.getByText("No payments recorded yet")).toBeInTheDocument();
  view.unmount();
  await load({ ...legacyFixture, expenses: [], settlements: [] });
  open();
  expect(screen.getByRole("button", { name: "Settle up" })).toBeDisabled();
  expect(screen.getByText("All settled up")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Settlement start date"), {
    target: { value: "2027-02-01" },
  });
  fireEvent.change(screen.getByLabelText("Settlement end date"), {
    target: { value: "2027-01-01" },
  });
  expect(screen.getByRole("alert")).toHaveTextContent("on or after");
});
