import { deleteDocument } from "@/lib/knowledge/store";

export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/documents/[id]">,
) {
  const { id } = await ctx.params;
  const ok = await deleteDocument(id);
  return ok
    ? Response.json({ ok: true })
    : Response.json({ error: "資料が見つかりません" }, { status: 404 });
}
