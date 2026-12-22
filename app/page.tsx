import NoorStage from '@/components/NoorStage';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ autostart?: string }>;
}) {
  const params = await searchParams;
  const initialInstant = params?.autostart === '1';

  return <NoorStage initialInstant={initialInstant} />;
}
