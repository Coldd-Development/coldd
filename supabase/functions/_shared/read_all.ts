// PostgREST returns at most 1,000 rows a request (the project's max-rows), whatever .limit()
// asks for, and says nothing when it cuts a result. A table that can pass that is read in
// ordered pages until a short page comes back. The query must have a stable order (a unique
// column last) or rows can repeat or go missing between pages.
//
//   const rows = await readAll((a, b) => admin.from("x").select("id, y").order("id").range(a, b));

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
type Page = PromiseLike<{ data: Obj[] | null; error: { message: string } | null }>;

const PAGE = 1000;

export async function readAll(page: (from: number, to: number) => Page, max = 100000): Promise<Obj[]> {
  const out: Obj[] = [];
  for (let from = 0; from < max; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}
