import { Skeleton } from "@/components/Loading";
import { Suspense } from "react";
import { Shell } from '@/components/Shell';
import { StudentDetail } from '@/components/Workspace';

type Props = { params: Promise<{ id: string }> };

async function StudentDetailContent({ params }: Props) {
  const { id } = await params;
  return <StudentDetail key={id} id={id}/>;
}

export default function Page({ params }: Props) {
  return (
    <Shell>
      <Suspense fallback={<Skeleton page="detail" />}>
        <StudentDetailContent params={params} />
      </Suspense>
    </Shell>
  );
}
