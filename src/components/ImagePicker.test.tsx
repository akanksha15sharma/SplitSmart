import { useState } from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { ImagePicker } from "./ImagePicker";
import * as images from "../lib/images";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function Picker() {
  const [image, setImage] = useState<string>();
  return (
    <ImagePicker
      label="Group cover"
      kind="cover"
      value={image}
      onChange={setImage}
    />
  );
}
it("prepares a local image, displays its preview, and removes it", async () => {
  vi.spyOn(images, "prepareImage").mockResolvedValue(
    "data:image/png;base64,aGVsbG8=",
  );
  render(<Picker />);
  fireEvent.change(screen.getByLabelText("Upload image"), {
    target: {
      files: [new File(["photo"], "cover.png", { type: "image/png" })],
    },
  });
  expect(await screen.findByAltText("Group cover preview")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove image" }));
  await waitFor(() =>
    expect(
      screen.queryByAltText("Group cover preview"),
    ).not.toBeInTheDocument(),
  );
});
it("rejects unsupported images before reading them", async () => {
  await expect(
    images.prepareImage(
      new File(["x"], "bad.svg", { type: "image/svg+xml" }),
      "cover",
    ),
  ).rejects.toThrow("JPEG, PNG, or WebP");
});
