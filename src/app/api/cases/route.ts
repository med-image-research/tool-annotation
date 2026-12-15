import { getSessionUser } from '@/server/auth/auth.service';
import type { NextRequest } from 'next/server';
import { connection } from 'next/server';
import type { CaseFilter, SplitFilter } from '@/lib/types/cases';
import {
  DEFAULT_CASES_PAGE_SIZE,
  listCases,
} from '@/server/cases/cases.service';

const VALID_FILTERS = new Set<CaseFilter>([
  'all',
  'pending',
  'unstarted',
  'in_progress',
  'abnormal',
  'has_boxes',
  'manual',
  'conflict',
  'verified',
  'reviewable',
  'adjudicated',
]);

const VALID_SPLITS = new Set<SplitFilter>(['all', 'train', 'val', 'test']);

export async function GET(req: NextRequest) {
  await connection();
  try {
    const user = await getSessionUser();
    if (!user)
      return Response.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
    const sp = req.nextUrl.searchParams;
    const page = Number.parseInt(sp.get('page') ?? '1', 10) || 1;
    const limit =
      Number.parseInt(sp.get('limit') ?? String(DEFAULT_CASES_PAGE_SIZE), 10) ||
      DEFAULT_CASES_PAGE_SIZE;
    const rawFilter = (sp.get('filter') ?? 'all') as CaseFilter;
    const rawSplit = (sp.get('split') ?? 'all') as SplitFilter;
    const q = sp.get('q') ?? '';
    const model = sp.get('model') ?? 'both';

    const payload = await listCases(
      {
        page,
        limit,
        filter: VALID_FILTERS.has(rawFilter) ? rawFilter : 'all',
        split: VALID_SPLITS.has(rawSplit) ? rawSplit : 'all',
        q,
        model,
      },
      user
    );

    return Response.json(payload, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('Failed to load cases:', err);
    return Response.json(
      { error: 'Không thể tải danh sách ca chụp' },
      { status: 500 }
    );
  }
}
