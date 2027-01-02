import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
  within,
} from "@testing-library/react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { ExpenseForm } from "./ExpenseForm";
import { useStore } from "../../store/useStore";
import { legacyFixture } from "../../test/legacyFixture";
import { writeData } from "../../lib/db";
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
  useStore.setState(legacyFixture);
});
it("saves a valid expense with the selected participants", async () => {
  const done = vi.fn();
  render(<ExpenseForm onDone={done} />);
  fireEvent.change(screen.getByLabelText("What was it for?"), {
    target: { value: "Coffee" },
  });
  fireEvent.change(screen.getByLabelText("Amount (USD)"), {
    target: { value: "12.50" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(useStore.getState().expenses[0]).toMatchObject({
    title: "Coffee",
    amount: 12.5,
    paidBy: "You",
    participants: ["You", "Alex", "Sarah", "Mike"],
  });
});
it("rejects expenses without participants", async () => {
  render(<ExpenseForm onDone={() => {}} />);
  for (const checkbox of within(
    screen.getByRole("group", { name: "Split between" }),
  ).getAllByRole("checkbox"))
    fireEvent.click(checkbox);
  fireEvent.change(screen.getByLabelText("What was it for?"), {
    target: { value: "Coffee" },
  });
  fireEvent.change(screen.getByLabelText("Amount (USD)"), {
    target: { value: "5" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "select at least one participant",
  );
});

it("uses stable member keys when a renamed or newly added member pays", async () => {
  const key = "member:stable-key";
  const group = {
    ...legacyFixture.groups[0],
    members: [...legacyFixture.groups[0].members, key],
    memberProfiles: { Sarah: { name: "Taylor" }, [key]: { name: "Morgan" } },
  };
  const data = {
    ...legacyFixture,
    groups: [group],
    profile: { name: "River", createdAt: "2027-01-01" },
  };
  await writeData(data);
  useStore.setState(data);
  const done = vi.fn();
  render(<ExpenseForm onDone={done} />);
  expect(screen.getByRole("option", { name: "Taylor" })).toHaveAttribute(
    "value",
    "Sarah",
  );
  expect(screen.getByRole("option", { name: "Morgan" })).toHaveAttribute(
    "value",
    key,
  );
  fireEvent.change(screen.getByLabelText("Paid by"), {
    target: { value: key },
  });
  fireEvent.change(screen.getByLabelText("What was it for?"), {
    target: { value: "Dinner" },
  });
  fireEvent.change(screen.getByLabelText("Amount (USD)"), {
    target: { value: "25" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(useStore.getState().expenses[0].paidBy).toBe(key);
});
