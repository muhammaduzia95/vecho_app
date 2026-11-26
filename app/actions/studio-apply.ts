'use server';
import { revalidatePath } from 'next/cache';
import { requireStore } from '@/lib/auth';
import { exec } from '@/lib/db';
import { activity, fail, guard, int, ok, str, type ActionState } from '@/lib/action';

/** Save Product Studio output to the product. */
export async function applyAiAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const pid = int(fd, 'product_id'), kind = str(fd, 'kind', 10);
    const r = kind === 'seo'
      ? await exec('UPDATE products SET seo_title = ?, seo_desc = ?, seo_tags = ? WHERE id = ? AND merchant_id = ?', [str(fd, 'title', 80), str(fd, 'desc', 170), str(fd, 'tags', 500), pid, s.id])
      : await exec('UPDATE products SET short_description = ?, description = ? WHERE id = ? AND merchant_id = ?', [str(fd, 'short', 3000), str(fd, 'long', 20000), pid, s.id]);
    if (!r.affectedRows) return fail('Product not found.');
    await activity(s.id, 'Product Studio updated a product');
    revalidatePath('/products/' + pid);
    return ok('Saved to the product');
  });
}
