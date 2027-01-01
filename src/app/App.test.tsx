import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
  cleanup,
} from "@testing-library/react";
import { afterEach, it, expect } from "vitest";
import { MemoryRouter } from "react-router-dom";
import App from "./App";
import { readData } from "../lib/db";
afterEach(() => cleanup());
it("creates a group, adds and edits a persisted expense, navigates and changes theme", async () => {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: /Hey Jamie/ });
  fireEvent.click(screen.getByRole("button", { name: "Start a new group" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Group name"), {
    target: { value: "Coffee friends" },
  });
  fireEvent.change(
    within(dialog).getByLabelText("Friends’ names, separated by commas"),
    { target: { value: "Taylor, Robin" } },
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Create group" }));
  await screen.findByRole("heading", { name: "Coffee friends" });
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  const expenseDialog = screen.getByRole("dialog");
  fireEvent.change(within(expenseDialog).getByLabelText("What was it for?"), {
    target: { value: "Morning coffee" },
  });
  fireEvent.change(within(expenseDialog).getByLabelText("Amount (USD)"), {
    target: { value: "9.01" },
  });
  const saved = await readData();
  const group = saved!.groups.find((g) => g.name === "Coffee friends")!;
  fireEvent.change(within(expenseDialog).getByLabelText("Group"), {
    target: { value: group.id },
  });
  fireEvent.click(
    within(expenseDialog).getByRole("button", { name: "Add expense" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole("link", { name: "All expenses" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search expenses" }), {
    target: { value: "Morning coffee" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Morning coffee/ }));
  fireEvent.change(screen.getByLabelText("Amount (USD)"), {
    target: { value: "12.01" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(
    (await readData())!.expenses.find((e) => e.title === "Morning coffee")!
      .amount,
  ).toBe(12.01);
  fireEvent.click(screen.getByRole("button", { name: "Use dark theme" }));
  expect(document.documentElement).toHaveClass("dark");
  fireEvent.click(screen.getByRole("link", { name: "Balances" }));
  expect(
    await screen.findByRole("heading", { name: "Let’s clear things up." }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Settle up" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getAllByRole("button", {
      name: "Record payment",
    })[0],
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await readData())!.settlements).toHaveLength(1);
}, 15000);
