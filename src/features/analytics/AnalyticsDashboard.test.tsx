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
import AnalyticsDashboard from "./AnalyticsDashboard";
import App from "../../app/App";
import { GroupForm } from "../groups/GroupForm";
import { useStore } from "../../store/useStore";
import * as db from "../../lib/db";
import { legacyFixture } from "../../test/legacyFixture";
import { emptyWorkspace } from "../../lib/workspace";
import type { AppData } from "../../types";
async function load(data: AppData = legacyFixture) {
  await db.writeData(data);
  useStore.setState({ ready: false, loadError: false, error: "" });
  await useStore.getState().init();
}
const open = () =>
  render(
    <MemoryRouter>
      <AnalyticsDashboard />
    </MemoryRouter>,
  );
beforeEach(async () => {
  await load();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
it("navigates to the dedicated analytics page from the workspace", async () => {
  await load({
    ...legacyFixture,
    profile: { name: "River", createdAt: "2027-01-01" },
  });
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <App />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("link", { name: "Analytics & budgets" }));
  expect(
    await screen.findByRole("heading", { name: "Understand your spending." }),
  ).toBeInTheDocument();
  expect(document.title).toContain("Spending analytics");
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "all" },
  });
  fireEvent.click(
    within(screen.getByLabelText("Expense drill-down")).getByRole("link", {
      name: /Existing shared expense/,
    }),
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByLabelText("What was it for?")).toHaveValue(
    "Existing shared expense",
  );
});
it("switches real group and personal views and drills into category, period and member records", () => {
  open();
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "all" },
  });
  const totals = screen.getByLabelText("Spending totals");
  expect(totals).toHaveTextContent("$24.00");
  expect(totals).toHaveTextContent("$6.00");
  fireEvent.click(screen.getByRole("button", { name: /Other \$24.00/ }));
  expect(
    screen.getByRole("heading", { name: "Explore: Other" }),
  ).toBeInTheDocument();
  expect(
    within(screen.getByLabelText("Expense drill-down")).getByText(
      "Existing shared expense",
    ),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear drill-down" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Explore 2026-12: $24.00" }),
  );
  expect(
    screen.getByRole("heading", { name: "Explore: 2026-12" }),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Explore Alex in Existing group" }),
  );
  expect(
    screen.getByRole("heading", { name: "Explore: Alex · Existing group" }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Spending view"), {
    target: { value: "personal" },
  });
  expect(
    screen.getByRole("button", { name: "Explore 2026-12: $6.00" }),
  ).toBeInTheDocument();
  expect(totals).toHaveTextContent("Your selected shares");
});
it("compares calendar periods, validates custom dates and resets empty views", () => {
  open();
  fireEvent.change(screen.getByLabelText("Period anchor date"), {
    target: { value: "2027-01-01" },
  });
  expect(screen.getByLabelText("Spending totals")).toHaveTextContent("-100.0%");
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "year" },
  });
  fireEvent.change(screen.getByLabelText("Period anchor date"), {
    target: { value: "2026-01-01" },
  });
  expect(screen.getByLabelText("Spending totals")).toHaveTextContent(
    "New spending",
  );
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "custom" },
  });
  fireEvent.change(screen.getByLabelText("Start date"), {
    target: { value: "2027-02-01" },
  });
  fireEvent.change(screen.getByLabelText("End date"), {
    target: { value: "2027-01-01" },
  });
  expect(screen.getByRole("alert")).toHaveTextContent("end on or after");
  expect(
    screen.getByRole("button", { name: "Download report" }),
  ).toBeDisabled();
  fireEvent.change(screen.getByLabelText("End date"), {
    target: { value: "2027-02-10" },
  });
  expect(screen.getByText("No spending in this view")).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "View all recorded spending" }),
  );
  expect(screen.getByLabelText("Spending totals")).toHaveTextContent("$24.00");
});
it("saves category budgets atomically, shows overspending and confirms removal without losing history", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));
  open();
  fireEvent.click(screen.getByRole("button", { name: "Set budget" }));
  fireEvent.change(screen.getByLabelText("Overall limit (USD)"), {
    target: { value: "30" },
  });
  fireEvent.change(screen.getByLabelText("Other limit (USD)"), {
    target: { value: "20" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save budget" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(screen.getByText("Over limit")).toBeInTheDocument();
  expect(screen.getByText(/\$4.00 over budget/)).toBeInTheDocument();
  expect((await db.readData())!.groups[0].budget).toEqual({
    amount: 30,
    period: "monthly",
    categoryLimits: { Other: 20 },
  });
  fireEvent.click(screen.getByRole("button", { name: "Edit budget" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove budget" }));
  expect(
    screen.getByRole("button", { name: "Keep budget" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Confirm removal" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  const saved = (await db.readData())!;
  expect(saved.groups[0].budget).toBeUndefined();
  expect(saved.expenses).toEqual(legacyFixture.expenses);
  expect(saved.settlements).toEqual(legacyFixture.settlements);
});
it("reports inconsistent limits and storage errors without false success", async () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "Set budget" }));
  fireEvent.change(screen.getByLabelText("Overall limit (USD)"), {
    target: { value: "10" },
  });
  fireEvent.change(screen.getByLabelText("Other limit (USD)"), {
    target: { value: "20" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save budget" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("fit within");
  fireEvent.change(screen.getByLabelText("Overall limit (USD)"), {
    target: { value: "30" },
  });
  vi.spyOn(db, "updateData").mockRejectedValueOnce(
    new Error("Storage is full"),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save budget" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Storage is full");
  expect((await db.readData())!.groups[0].budget).toBeUndefined();
});
it("downloads a filtered report and displays download failures", () => {
  const create = vi.fn(() => "blob:report");
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: create,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  open();
  fireEvent.change(screen.getByLabelText("Period"), {
    target: { value: "all" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Download report" }));
  expect(create).toHaveBeenCalledOnce();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Spending report downloaded",
  );
  create.mockImplementationOnce(() => {
    throw new Error("Download unavailable");
  });
  fireEvent.click(screen.getByRole("button", { name: "Download report" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Download unavailable");
});
it("provides empty states and keeps archived budgets read only", async () => {
  await load(emptyWorkspace());
  const v = open();
  expect(screen.getByText("No spending in this view")).toBeInTheDocument();
  expect(
    screen.getByText("Create a group to set overall and category budgets."),
  ).toBeInTheDocument();
  v.unmount();
  await load({
    ...legacyFixture,
    groups: [
      {
        ...legacyFixture.groups[0],
        archivedAt: "2027-01-01",
        budget: { amount: 30, period: "total" },
      },
    ],
  });
  open();
  expect(
    screen.getByText("Archived · All time through today"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Edit budget" }),
  ).not.toBeInTheDocument();
});

it("preserves category limits when editing existing group details", async () => {
  const group = {
    ...legacyFixture.groups[0],
    budget: {
      amount: 100,
      period: "monthly" as const,
      categoryLimits: { Other: 20 },
    },
  };
  await load({ ...legacyFixture, groups: [group] });
  const done = vi.fn();
  render(<GroupForm group={group} onDone={done} />);
  fireEvent.change(screen.getByLabelText("Group name"), {
    target: { value: "Renamed" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save group details" }));
  await waitFor(() => expect(done).toHaveBeenCalled());
  expect((await db.readData())!.groups[0].budget?.categoryLimits).toEqual({
    Other: 20,
  });
});
