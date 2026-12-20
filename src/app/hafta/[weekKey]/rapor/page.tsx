import { Suspense } from "react";
import { getLogo } from '@/lib/logo';
import { Shell } from '@/components/Shell';
import { Report } from '@/components/Workspace';

type Props = { params: Promise<{ weekKey: string }> };

async function ReportContent({ params }: Props) {
  const { weekKey } = await params;
  return <Report weekKey={weekKey} logo={getLogo()}/>;
}

export default function Page({ params }: Props) {
  return (
    <Shell>
      <Suspense fallback={<p role="status">Yükleniyor…</p>}>
        <ReportContent params={params} />
      </Suspense>
    </Shell>
  );
}
