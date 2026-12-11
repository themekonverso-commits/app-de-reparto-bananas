import { ImageResponse } from "next/og";

const SIZES = new Set(["180", "192", "512"]);

/** Iconos PNG de la app (pin con recorrido), generados a partir de este código. */
export async function GET(_req: Request, ctx: RouteContext<"/icons/[size]">) {
  const { size } = await ctx.params;
  if (!SIZES.has(size)) return new Response("Tamaño no válido", { status: 404 });
  const px = Number(size);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0f766e" }}>
        <svg width={px * 0.62} height={px * 0.62} viewBox="0 0 64 64">
          <path d="M14 50 C 24 50, 22 32, 32 32 S 42 16, 50 14" stroke="#ccfbf1" strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray="1 7" />
          <circle cx="14" cy="50" r="5" fill="#ccfbf1" />
          <path d="M50 4 C 43 4, 38 9, 38 16 C 38 25, 50 36, 50 36 C 50 36, 62 25, 62 16 C 62 9, 57 4, 50 4 Z" fill="#ffffff" />
          <circle cx="50" cy="16" r="5" fill="#0f766e" />
        </svg>
      </div>
    ),
    { width: px, height: px, headers: { "Cache-Control": "public, max-age=86400, immutable" } },
  );
}
