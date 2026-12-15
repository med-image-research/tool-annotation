import 'server-only';
import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import { getSessionUser } from '@/server/auth/auth.service';
import {
  DEFAULT_CASES_PAGE_SIZE,
  getCaseDetail,
  listCases,
} from '@/server/cases/cases.service';
import { Workstation } from './Workstation';
import { WorkstationLoading } from './WorkstationLoading';

interface WorkstationPageProps {
  params?: Promise<{ imageId: string }>;
}

async function WorkstationLoader({ params }: WorkstationPageProps) {
  await connection();
  const [initialUser, route] = await Promise.all([getSessionUser(), params]);
  if (!initialUser) redirect('/login');

  const initialFilter = isAdjudicatorUser(initialUser) ? 'conflict' : 'all';
  const imageId = route?.imageId;
  const [initialPage, requestedCase] = await Promise.all([
    listCases(
      {
        page: 1,
        limit: DEFAULT_CASES_PAGE_SIZE,
        filter: initialFilter,
      },
      initialUser
    ),
    imageId ? getCaseDetail(imageId, initialUser) : null,
  ]);
  if (imageId && !requestedCase) notFound();

  const firstId = initialPage.cases[0]?.imageId;
  const initialCase = imageId
    ? requestedCase
    : firstId
      ? await getCaseDetail(firstId, initialUser)
      : null;

  return (
    <Workstation
      initialPage={initialPage}
      initialCase={initialCase}
      initialUser={initialUser}
      initialFilter={initialFilter}
    />
  );
}

export function WorkstationPage(props: WorkstationPageProps) {
  return (
    <Suspense fallback={<WorkstationLoading />}>
      <WorkstationLoader {...props} />
    </Suspense>
  );
}
