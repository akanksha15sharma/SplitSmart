import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { SettingsPanel } from "./SettingsPanel";
import { useStore } from "../../store/useStore";
import { receiptFixture } from "../../test/receiptFixture";
import { legacyFixture } from "../../test/legacyFixture";
import { emptyWorkspace } from "../../lib/workspace";
import { serializeBackup, parseBackup } from "../../lib/backup";
import { readData, writeData } from "../../lib/db";
beforeEach(async () => {
  const data = {
    ...emptyWorkspace(),
    profile: { name: "River", createdAt: "2027-01-01" },
  };
  await writeData(data);
  useStore.setState({
    ...data,
    receiptLibrary: undefined,
    ready: true,
    loadError: false,
    error: "",
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("downloads a full workspace backup and previews a restore before merging", async () => {
  const notice = vi.fn();
  const create = vi.fn<(blob: Blob) => string>(() => "blob:backup");
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: create,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(
    <MemoryRouter>
      <SettingsPanel
        dark={false}
        onTheme={() => {}}
        exportCSV={() => {}}
        onNotice={notice}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Download backup" }));
  expect(create).toHaveBeenCalledOnce();
  expect(notice).toHaveBeenCalled();
  const blob = create.mock.calls[0]?.[0] as Blob | undefined;
  expect(blob).toBeInstanceOf(Blob);
  const file = new File([serializeBackup(legacyFixture)], "backup.json", {
    type: "application/json",
  });
  Object.defineProperty(file, "text", {
    value: async () => serializeBackup(legacyFixture),
  });
  fireEvent.change(screen.getByLabelText("Workspace backup file"), {
    target: { files: [file] },
  });
  expect(
    await screen.findByRole("dialog", {
      name: "Restore your workspace backup",
    }),
  ).toBeInTheDocument();
  expect((await readData())!.groups).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Restore backup" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  const saved = (await readData())!;
  expect(saved.groups).toEqual(legacyFixture.groups);
  expect(saved.profile!.name).toBe("River");
  expect(parseBackup(serializeBackup(saved))).toEqual(saved);
});
it("rejects malformed restore files without changing saved data", async () => {
  render(
    <MemoryRouter>
      <SettingsPanel
        dark={false}
        onTheme={() => {}}
        exportCSV={() => {}}
        onNotice={() => {}}
      />
    </MemoryRouter>,
  );
  const file = new File(["invalid"], "invalid.json");
  Object.defineProperty(file, "text", { value: async () => "invalid" });
  fireEvent.change(screen.getByLabelText("Workspace backup file"), {
    target: { files: [file] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "valid SplitSmart JSON backup",
  );
  expect((await readData())!.groups).toEqual([]);
});

it("includes the standalone receipt library in the downloadable workspace backup", async () => {
  await useStore.getState().saveReceipt(receiptFixture);
  const create = vi.fn<(blob: Blob) => string>(() => "blob:receipt-backup");
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: create,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(
    <MemoryRouter>
      <SettingsPanel
        dark={false}
        onTheme={() => {}}
        exportCSV={() => {}}
        onNotice={() => {}}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Download backup" }));
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(create.mock.calls[0][0]);
  });
  expect(parseBackup(raw).receiptLibrary?.[0].id).toBe(receiptFixture.id);
});
