export interface SystemImage {
  packageId: string;
  api: number;
  flavor: string;
  abi: string;
}
export function parseSystemImages(text: string): SystemImage[] {
  return [
    ...new Set(
      text.split(/\r?\n/).map((line) => line.trim().split(/\s*\|\s*/)[0] ?? ""),
    ),
  ].flatMap((packageId) => {
    const m =
      /^system-images;android-(\d{1,3}(?:\.\d{1,2})?);(default|google_apis|google_apis_playstore);(x86_64|arm64-v8a|x86)$/.exec(
        packageId,
      );
    return m?.[1] && m[2] && m[3]
      ? [{ packageId, api: Math.trunc(Number(m[1])), flavor: m[2], abi: m[3] }]
      : [];
  });
}
export function selectImages(
  images: SystemImage[],
  minSdk: number,
  abi: string,
  requirePlay = false,
) {
  return images
    .filter(
      (image) =>
        image.api >= minSdk &&
        image.abi === abi &&
        (!requirePlay || image.flavor === "google_apis_playstore"),
    )
    .sort((a, b) => b.api - a.api || a.packageId.localeCompare(b.packageId));
}
