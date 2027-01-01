export async function prepareImage(
  file: File,
  kind: "cover" | "avatar",
): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  if (file.size > 5 * 1024 * 1024)
    throw new Error("Choose an image smaller than 5 MB.");
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const value = new Image();
    value.onload = () => resolve(value);
    value.onerror = () =>
      reject(new Error("This image could not be opened. Try another file."));
    value.src = source;
  });
  const canvas = document.createElement("canvas");
  canvas.width = kind === "cover" ? 1400 : 256;
  canvas.height = kind === "cover" ? 600 : 256;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare this image.");
  const scale = Math.max(
    canvas.width / image.naturalWidth,
    canvas.height / image.naturalHeight,
  );
  context.fillStyle = "#edf1e3";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    image,
    (canvas.width - image.naturalWidth * scale) / 2,
    (canvas.height - image.naturalHeight * scale) / 2,
    image.naturalWidth * scale,
    image.naturalHeight * scale,
  );
  let result = canvas.toDataURL("image/jpeg", 0.8);
  if (result.length > 900_000) result = canvas.toDataURL("image/jpeg", 0.55);
  if (result.length > 900_000)
    throw new Error(
      "This image is too detailed to store. Choose a smaller image.",
    );
  return result;
}
