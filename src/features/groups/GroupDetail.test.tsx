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
import App from "../../app/App";
import { useStore } from "../../store/useStore";
import { readData, writeData } from "../../lib/db";
import { legacyFixture } from "../../test/legacyFixture";
import { activeMembers, memberName } from "../../lib/groups";
beforeEach(async () => {
  await writeData({
    ...legacyFixture,
    profile: { name: "River", createdAt: "2027-01-01" },
  });
  useStore.setState({ ready: false, loadError: false, error: "" });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const open = (path = "/groups/saved-group") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
const card = (name: string) =>
  within(screen.getByRole("heading", { name }).closest("article")!);
it("edits group metadata and budget, blocks unpaid removal, and safely removes and restores a settled member", async () => {
  open();
  await screen.findByRole("heading", { name: "Existing group" });
  fireEvent.click(screen.getByRole("button", { name: "Edit group" }));
  fireEvent.change(screen.getByLabelText("Group name"), {
    target: { value: "Our apartment" },
  });
  fireEvent.change(screen.getByLabelText("Group category"), {
    target: { value: "roommates" },
  });
  fireEvent.change(screen.getByLabelText("Description (optional)"), {
    target: { value: "Shared home costs" },
  });
  fireEvent.click(screen.getByLabelText("Set a group budget"));
  fireEvent.change(screen.getByLabelText("Budget amount (USD)"), {
    target: { value: "100" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save group details" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(
    screen.getByRole("heading", { name: "Our apartment" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("meter", { name: "Group budget used" }),
  ).toHaveAttribute("aria-valuenow", "24");
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  expect(
    card("Sarah").getByRole("button", { name: "Remove member" }),
  ).toBeDisabled();
  fireEvent.click(card("Alex").getByRole("button", { name: "Remove member" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }),
  );
  expect(activeMembers((await readData())!.groups[0])).toContain("Alex");
  fireEvent.click(card("Alex").getByRole("button", { name: "Remove member" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Remove member",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(activeMembers((await readData())!.groups[0])).not.toContain("Alex");
  expect((await readData())!.expenses).toEqual(legacyFixture.expenses);
  fireEvent.click(
    screen.getByText("Past members (1) · financial history kept"),
  );
  fireEvent.click(card("Alex").getByRole("button", { name: "Restore member" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Restore member",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(activeMembers((await readData())!.groups[0])).toContain("Alex");
  fireEvent.click(card("Sarah").getByRole("button", { name: "Edit profile" }));
  fireEvent.change(screen.getByLabelText("Member name"), {
    target: { value: "Taylor" },
  });
  fireEvent.change(screen.getByLabelText("Profile notes (optional)"), {
    target: { value: "Local household notes" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save member profile" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(card("Taylor").getByText("Local household notes")).toBeInTheDocument();
  expect((await readData())!.expenses[0].participants).toContain("Sarah");
  fireEvent.click(screen.getByRole("link", { name: "Expense history" }));
  expect(screen.getByRole("option", { name: "Taylor" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("History category"), {
    target: { value: "Travel" },
  });
  expect(
    screen.getByRole("heading", { name: "No expenses match these filters" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
  expect(
    screen.getByRole("button", { name: "Edit Existing shared expense" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Analytics" }));
  expect(
    screen.getByRole("heading", { name: "Spending by category" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: "Member contributions" }),
  ).toBeInTheDocument();
  expect((await readData())!.groups[0].budget!.amount).toBe(100);
}, 20000);
it("adds a local member, archives with confirmation, reads history, and restores from archived groups", async () => {
  open();
  await screen.findByRole("heading", { name: "Existing group" });
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  fireEvent.click(screen.getByRole("button", { name: "Add member" }));
  fireEvent.change(screen.getByLabelText("Member name"), {
    target: { value: "Morgan" },
  });
  fireEvent.change(screen.getByLabelText("Email (optional)"), {
    target: { value: "morgan@example.test" },
  });
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Add member",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(screen.getByRole("heading", { name: "Morgan" })).toBeInTheDocument();
  const group = (await readData())!.groups[0];
  expect(memberName(group, group.members.at(-1)!)).toBe("Morgan");
  fireEvent.click(screen.getByRole("button", { name: "Archive group" }));
  expect(
    screen.getByText(/still has outstanding balances/),
  ).toBeInTheDocument();
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Archive group",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(
    screen.queryByRole("button", { name: "Add expense" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add member" })).toBeDisabled();
  fireEvent.click(screen.getByRole("link", { name: "Expense history" }));
  fireEvent.click(
    screen.getByRole("button", { name: "View Existing shared expense" }),
  );
  expect(
    screen.getByRole("dialog", { name: "Expense details" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Delete expense" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
  fireEvent.click(screen.getByRole("link", { name: "All groups" }));
  fireEvent.click(screen.getByRole("button", { name: /Archived/ }));
  fireEvent.click(screen.getByRole("button", { name: "Open Existing group" }));
  fireEvent.click(screen.getByRole("button", { name: "Restore group" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Restore group",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await readData())!.groups[0].archivedAt).toBeUndefined();
  expect((await readData())!.expenses).toEqual(legacyFixture.expenses);
}, 20000);
it("confirms group-specific external payments and shows updated individual balances", async () => {
  open();
  await screen.findByRole("heading", { name: "Existing group" });
  fireEvent.click(screen.getAllByRole("button", { name: "Record payment" })[0]);
  const dialog = screen.getByRole("dialog", {
    name: "Record an external payment",
  });
  fireEvent.change(within(dialog).getByLabelText("Payment method"), {
    target: { value: "bank" },
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Review payment" }),
  );
  await within(dialog).findByRole("button", { name: "Confirm payment" });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm payment" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await readData())!.settlements).toHaveLength(2);
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  expect(card("Sarah").getByText("$0.00")).toBeInTheDocument();
  expect(
    card("Sarah").getByRole("button", { name: "Remove member" }),
  ).toBeEnabled();
});
