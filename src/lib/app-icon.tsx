export const ICON_BACKGROUND = "#16181d";
export const ICON_ACCENT = "#fcd535";

/**
 * The app icon for `ImageResponse`: three rising bars on ink. `art` is the share of
 * the square the bars take; keep it at 0.6 or less so the bars stay inside the safe
 * zone when a launcher crops the icon to a circle (maskable icons).
 */
export function AppIconArt({ size, art = 0.56 }: { size: number; art?: number }) {
  const box = Math.round(size * art);
  const gap = Math.round(box * 0.1);
  const bar = Math.round((box - gap * 2) / 3);
  const radius = Math.max(1, Math.round(bar * 0.22));
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: ICON_BACKGROUND,
      }}
    >
      <div style={{ width: box, height: box, display: "flex", alignItems: "flex-end", gap }}>
        {[0.42, 0.7, 1].map((height) => (
          <div
            key={height}
            style={{
              width: bar,
              height: Math.round(box * height),
              background: ICON_ACCENT,
              borderRadius: radius,
            }}
          />
        ))}
      </div>
    </div>
  );
}
