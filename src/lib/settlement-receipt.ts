import type { AppData, Settlement } from "../types";
import { settlementReceipt } from "./settlements";
import { downloadFile } from "./backup";
export function downloadSettlementReceipt(
  payment: Settlement,
  data: Pick<AppData, "groups" | "profile">,
) {
  const group = data.groups.find((g) => g.id === payment.groupId);
  if (!group) throw new Error("The payment group could not be found.");
  const id = payment.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "record";
  downloadFile(
    settlementReceipt(payment, group, data.profile),
    `splitsmart-settlement-${payment.date}-${id}.html`,
    "text/html;charset=utf-8;",
  );
}
