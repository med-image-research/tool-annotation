import { WorkstationPage } from '@/components/workstation/WorkstationPage';

export default function CasePage({ params }: PageProps<'/case/[imageId]'>) {
  return <WorkstationPage params={params} />;
}
