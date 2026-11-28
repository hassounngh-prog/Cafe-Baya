import { HStack } from '@astryxdesign/core/HStack';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { VStack } from '@astryxdesign/core/VStack';

const Line = ({ width, index = 0 }: { width: number | string; index?: number }) => (
  <Skeleton width={width} height={16} index={index} />
);

function OverviewSkeleton() {
  return (
    <VStack gap={4}>
      <Skeleton width={220} height={28} />
      <Skeleton width={160} height={32} />
      <HStack gap={4}>
        <Skeleton width={180} height={88} index={0} />
        <Skeleton width={180} height={88} index={1} />
      </HStack>
      <Skeleton width={280} height={88} index={2} />
      <Line width={320} index={3} />
      <Line width={240} index={4} />
    </VStack>
  );
}

function CatalogueSkeleton() {
  return (
    <VStack gap={4}>
      <Skeleton width={200} height={28} />
      <Skeleton width="100%" height={72} index={0} />
      <Skeleton width="100%" height={72} index={1} />
      <Line width={180} index={2} />
      <Line width="80%" index={3} />
      <Line width="70%" index={4} />
    </VStack>
  );
}

function StockSkeleton() {
  return (
    <VStack gap={4}>
      <Skeleton width={160} height={28} />
      <Skeleton width="100%" height={120} index={0} />
      <Skeleton width="100%" height={96} index={1} />
      <Skeleton width="100%" height={96} index={2} />
    </VStack>
  );
}

function HistorySkeleton() {
  return (
    <VStack gap={4}>
      <Skeleton width={180} height={28} />
      <Skeleton width={200} height={32} index={0} />
      {[0, 1, 2, 3, 4].map((row) => (
        <Skeleton key={row} width="100%" height={36} index={row} />
      ))}
    </VStack>
  );
}

function CredentialsSkeleton() {
  return (
    <VStack gap={4}>
      <Skeleton width={260} height={28} />
      <Skeleton width="100%" height={72} index={0} />
      <Skeleton width="100%" height={72} index={1} />
      <Skeleton width="100%" height={72} index={2} />
      <Skeleton width={180} height={32} index={3} />
    </VStack>
  );
}

export function PageSkeleton({ path }: { path: string }) {
  if (path.startsWith('/catalogue')) return <CatalogueSkeleton />;
  if (path.startsWith('/stock')) return <StockSkeleton />;
  if (path.startsWith('/history')) return <HistorySkeleton />;
  if (path.startsWith('/credentials')) return <CredentialsSkeleton />;
  return <OverviewSkeleton />;
}
