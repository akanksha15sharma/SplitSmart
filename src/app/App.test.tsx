import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
  cleanup,
} from "@testing-library/react";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import App from "./App";
import * as db from "../lib/db";
import { useStore } from "../store/useStore";
import { emptyWorkspace } from "../lib/workspace";
import { legacyFixture } from "../test/legacyFixture";
beforeEach(async () => {
  await db.writeData(emptyWorkspace());
  useStore.setState({
    ...emptyWorkspace(),
    profile: undefined,
    ready: false,
    loadError: false,
    error: "",
  });
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const open = (path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
async function start(name = "River") {
  fireEvent.click(await screen.findByRole("link", { name: "Get started" }));
  fireEvent.change(screen.getByLabelText("Your name"), {
    target: { value: name },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}
it("starts empty, completes optional onboarding, creates a group, and calculates real balances", async () => {
  open();
  expect(
    await screen.findByRole("heading", { name: /Share the good times/ }),
  ).toBeInTheDocument();
  expect(await db.readData()).toEqual(emptyWorkspace());
  await start();
  fireEvent.click(
    screen.getByRole("button", { name: "I’ll make a group later" }),
  );
  expect(
    await screen.findByRole("heading", { name: /Welcome, River/ }),
  ).toBeInTheDocument();
  const summary = screen.getByRole("region", { name: "Balance summary" });
  expect(within(summary).getAllByText("$0.00")).toHaveLength(3);
  expect(screen.queryByText("Jamie Davis")).not.toBeInTheDocument();
  fireEvent.click(
    screen.getAllByRole("button", { name: "Create your first group" })[0],
  );
  const groupDialog = screen.getByRole("dialog");
  fireEvent.change(within(groupDialog).getByLabelText("Group name"), {
    target: { value: "Coffee friends" },
  });
  fireEvent.change(
    within(groupDialog).getByLabelText("Friends’ names, separated by commas"),
    { target: { value: "Taylor, Robin" } },
  );
  fireEvent.click(
    within(groupDialog).getByRole("button", { name: "Create group" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  fireEvent.change(screen.getByLabelText("What was it for?"), {
    target: { value: "Morning coffee" },
  });
  fireEvent.change(screen.getByLabelText("Amount (USD)"), {
    target: { value: "12.01" },
  });
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Add expense",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Workspace navigation" }),
    ).getByRole("link", { name: "Overview" }),
  );
  expect(
    within(screen.getByRole("region", { name: "Balance summary" })).getByText(
      "$8.00",
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "$4.01" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "All expenses" }));
  fireEvent.change(screen.getByLabelText("Search expenses"), {
    target: { value: "Morning" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Edit Morning coffee" }));
  fireEvent.change(screen.getByLabelText("Amount (USD)"), {
    target: { value: "9.01" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await db.readData())!.expenses[0].amount).toBe(9.01);
  fireEvent.click(screen.getByRole("button", { name: "Use dark theme" }));
  expect(document.documentElement).toHaveClass("dark");
  fireEvent.click(screen.getByRole("link", { name: "Balances" }));
  fireEvent.click(await screen.findByRole("button", { name: "Settle up" }));
  fireEvent.change(screen.getByLabelText("Payment method"), {
    target: { value: "cash" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Review payment" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Confirm payment" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await db.readData())!.settlements).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Edit your profile" }));
  fireEvent.change(screen.getByLabelText("Your name"), {
    target: { value: "River Lee" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  expect(
    await screen.findByText("Your profile has been updated."),
  ).toBeInTheDocument();
  expect((await db.readData())!.profile!.name).toBe("River Lee");
}, 20000);
it("personalizes an old workspace without changing any existing records", async () => {
  await db.writeData(legacyFixture);
  open();
  await screen.findByRole("heading", {
    name: "First, what should we call you?",
  });
  fireEvent.change(screen.getByLabelText("Your name"), {
    target: { value: "Avery" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Keep my existing groups" }),
  );
  await screen.findByRole("heading", { name: /Welcome back, Avery/ });
  const saved = await db.readData();
  expect(saved!.groups).toEqual(legacyFixture.groups);
  expect(saved!.expenses).toEqual(legacyFixture.expenses);
  expect(saved!.settlements).toEqual(legacyFixture.settlements);
  expect(saved!.profile!.name).toBe("Avery");
});
it("shows an accessible recovery screen after storage failure and retries without overwriting data", async () => {
  const read = vi
    .spyOn(db, "readData")
    .mockRejectedValueOnce(new Error("denied"));
  const write = vi.spyOn(db, "writeData");
  open();
  expect(
    await screen.findByRole("heading", {
      name: "Your workspace needs a moment",
    }),
  ).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Retry opening workspace" }),
  );
  expect(
    await screen.findByRole("heading", { name: /Share the good times/ }),
  ).toBeInTheDocument();
  expect(read).toHaveBeenCalledTimes(2);
});
it("keeps onboarding open and reports failed saves", async () => {
  open();
  await start();
  vi.spyOn(db, "updateData").mockRejectedValueOnce(
    new Error("Storage is full."),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "I’ll make a group later" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Storage is full.",
  );
  expect(useStore.getState().profile).toBeUndefined();
  expect(
    screen.getByRole("heading", { name: "Who’s in your first group?" }),
  ).toBeInTheDocument();
});
it("handles unknown routes without exposing a broken workspace", async () => {
  open("/missing");
  expect(
    await screen.findByRole("heading", { name: "This page isn’t here." }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Back to SplitSmart" }),
  ).toHaveAttribute("href", "/");
});

it("allows first-group onboarding and handles empty search, deletion, and navigation links", async () => {
  open();
  await start("Morgan");
  fireEvent.change(screen.getByLabelText("Group name"), {
    target: { value: "Our home" },
  });
  fireEvent.change(screen.getByLabelText("Friends’ names"), {
    target: { value: "Alex" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Create group & continue" }),
  );
  await screen.findByRole("heading", { name: /Welcome, Morgan/ });
  fireEvent.click(
    screen.getAllByRole("button", { name: "Add your first expense" })[0],
  );
  fireEvent.change(screen.getByLabelText("What was it for?"), {
    target: { value: "Groceries" },
  });
  fireEvent.change(screen.getByLabelText("Amount (USD)"), {
    target: { value: "20" },
  });
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Add expense",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole("link", { name: "View all expenses" }));
  fireEvent.change(screen.getByLabelText("Search expenses"), {
    target: { value: "Nothing matches" },
  });
  expect(
    screen.getByRole("heading", { name: "No expenses match your search" }),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Clear search and filters" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit Groceries" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete expense" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect((await db.readData())!.expenses).toEqual([]);
  fireEvent.click(screen.getByRole("link", { name: "Settings" }));
  expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
  fireEvent.click(screen.getByRole("link", { name: "About SplitSmart" }));
  expect(screen.getByRole("link", { name: "Your workspace" })).toHaveAttribute(
    "href",
    "/dashboard",
  );
}, 20000);

it("makes the mobile menu keyboard accessible and returns focus on Escape", async () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  await db.writeData({
    ...emptyWorkspace(),
    profile: { name: "River", createdAt: "2027-01-01" },
  });
  open("/dashboard");
  const toggle = await screen.findByRole("button", {
    name: "Toggle navigation",
  });
  toggle.focus();
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  const menu = screen.getByRole("dialog", { name: "Workspace menu" });
  expect(
    within(menu).getByRole("link", { name: "SplitSmart workspace" }),
  ).toHaveFocus();
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(
    within(menu).getByRole("button", { name: "Edit your profile" }),
  ).toHaveFocus();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(toggle).toHaveFocus();
  vi.unstubAllGlobals();
});
