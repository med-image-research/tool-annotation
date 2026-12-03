import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Workstation } from '@/components/Workstation';
import { WorkstationLoading } from '@/components/WorkstationLoading';
import { isAdjudicatorUser } from '@/domain/consensus';
import type { CaseFilter } from '@/lib/types';
import { getSessionUser } from '@/server/auth.service';
import {
  DEFAULT_CASES_PAGE_SIZE,
  getCaseDetail,
  listCases,
} from '@/server/cases.service';

async function WorkstationLoader() {
  await connection();
  const initialUser = await getSessionUser();
  if (!initialUser) {
    redirect('/login');
  }

  const initialFilter: CaseFilter = isAdjudicatorUser(initialUser)
    ? 'conflict'
    : 'all';

  const initialPage = await listCases({
    page: 1,
    limit: DEFAULT_CASES_PAGE_SIZE,
    filter: initialFilter,
  });
  const firstId = initialPage.cases[0]?.imageId ?? null;
  const initialCase = firstId ? await getCaseDetail(firstId, initialUser) : null;

  return (
    <Workstation
      initialPage={initialPage}
      initialCase={initialCase}
      initialUser={initialUser}
      initialFilter={initialFilter}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<WorkstationLoading />}>
      <WorkstationLoader />
    </Suspense>
  );
}
