import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Workstation } from '@/components/Workstation';
import { WorkstationLoading } from '@/components/WorkstationLoading';
import { isAdjudicatorUser } from '@/domain/consensus';
import { getSessionUser } from '@/server/auth.service';
import {
  DEFAULT_CASES_PAGE_SIZE,
  getCaseDetail,
  listCases,
} from '@/server/cases.service';

async function CaseLoader({
  params,
}: {
  params: Promise<{ imageId: string }>;
}) {
  await connection();
  const initialUser = await getSessionUser();
  if (!initialUser) {
    redirect('/login');
  }

  const initialFilter = isAdjudicatorUser(initialUser) ? 'conflict' : 'all';

  const [{ imageId }, initialPage] = await Promise.all([
    params,
    listCases({ page: 1, limit: DEFAULT_CASES_PAGE_SIZE, filter: initialFilter }),
  ]);
  const decodedId = decodeURIComponent(imageId);
  const targetId = decodedId || initialPage.cases[0]?.imageId || null;
  const initialCase = targetId ? await getCaseDetail(targetId, initialUser) : null;

  return (
    <Workstation
      initialPage={initialPage}
      initialCase={initialCase}
      initialUser={initialUser}
      initialFilter={initialFilter}
    />
  );
}

export default function CasePage({ params }: PageProps<'/case/[imageId]'>) {
  return (
    <Suspense fallback={<WorkstationLoading />}>
      <CaseLoader params={params} />
    </Suspense>
  );
}
