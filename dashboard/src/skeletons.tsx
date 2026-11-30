import { Center } from '@astryxdesign/core/Center';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { VStack } from '@astryxdesign/core/VStack';

// Each placeholder mirrors the matching page's first-load stack (DESIGN 6.3):
// same gap and block heights, so handing off from Suspense to the page causes
// no layout shift. Widths stay fluid so nothing clips on a 320px viewport.
const Line = ({ width, index = 0 }: { width: string; index?: number }) => (
  <Skeleton width={width} height={16} index={index} />
);

function OverviewSkeleton() {
  return (
    <VStack gap={3}>
      <Skeleton width={200} height={28} />
      <Skeleton width="100%" height={80} index={0} />
      <Skeleton width="100%" height={80} index={1} />
    </VStack>
  );
}

function CatalogueSkeleton() {
  return (
    <VStack gap={3}>
      <Skeleton width={200} height={28} />
      <Skeleton width="100%" height={96} index={0} />
      <Skeleton width="100%" height={96} index={1} />
    </VStack>
  );
}

function StockSkeleton() {
  return (
    <VStack gap={3}>
      <Skeleton width={160} height={28} />
      <Skeleton width="100%" height={128} index={0} />
      <Skeleton width="100%" height={96} index={1} />
    </VStack>
  );
}

function HistorySkeleton() {
  return (
    <VStack gap={3}>
      <Skeleton width="45%" height={28} />
      <Skeleton width="50%" height={32} index={0} />
      {[0, 1, 2, 3].map((row) => (
        <Skeleton key={row} width="100%" height={36} index={row} />
      ))}
    </VStack>
  );
}

function CredentialsSkeleton() {
  return (
    <Center axis="horizontal" width="100%">
      <VStack gap={3} width="100%" maxWidth={520}>
        <Skeleton width="60%" height={28} />
        <Skeleton width="100%" height={48} index={0} />
        <Skeleton width="100%" height={48} index={1} />
        <Skeleton width="100%" height={48} index={2} />
        <Line width="60%" index={3} />
      </VStack>
    </Center>
  );
}

export function PageSkeleton({ path }: { path: string }) {
  if (path.startsWith('/catalogue')) return <CatalogueSkeleton />;
  if (path.startsWith('/stock')) return <StockSkeleton />;
  if (path.startsWith('/history')) return <HistorySkeleton />;
  if (path.startsWith('/credentials')) return <CredentialsSkeleton />;
  return <OverviewSkeleton />;
}
