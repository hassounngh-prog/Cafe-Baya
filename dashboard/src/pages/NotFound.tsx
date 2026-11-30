import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { wrapStyle } from '../layout.ts';

export function NotFoundPage() {
  return (
    <Card maxWidth={480}>
      <VStack gap={3}>
        <Heading level={1}>Page not found</Heading>
        <Text style={wrapStyle}>There is no Owner page at this address. The dashboard has not changed your data.</Text>
        <Button label="Back to Overview" href="/" variant="primary" />
      </VStack>
    </Card>
  );
}
