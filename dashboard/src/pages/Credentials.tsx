import { useState, type FormEvent } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { api, type Shift } from '../api.ts';
import { wrapStyle } from '../layout.ts';
import { FieldError, useAction } from '../ui.tsx';

export function CredentialsPage() {
  const creating = useAction('Worker credential created.');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [shift, setShift] = useState<Shift>('morning');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!username.trim()) next.username = 'Enter a Worker username.';
    if (!password) next.password = 'Enter a Worker password.';
    setErrors(next);
    if (Object.keys(next).length) return;
    if (await creating.run(async () => {
      await api.workerCredential(username.trim(), password, shift);
    })) {
      setUsername('');
      setPassword('');
    }
  }

  const status = creating.phase === 'loading'
    ? 'Creating the Worker credential…'
    : creating.phase === 'success'
      ? 'Worker credential created.'
      : creating.phase === 'error'
        ? 'The credential was not created. Check the server message and try again.'
        : 'Ready to create a Worker credential.';

  return (
    <Card maxWidth={520}>
      <form onSubmit={(event) => void submit(event)}>
        <VStack gap={3}>
          <Heading level={1}>Worker credentials</Heading>
          <Text style={wrapStyle}>Create a credential and assign the Shift in which that Worker may record.</Text>
          <TextInput label="Worker username" value={username} onChange={setUsername} isRequired width="100%" />
          <FieldError message={errors['username']} />
          <TextInput label="Password" type="password" value={password} onChange={setPassword} isRequired width="100%" />
          <FieldError message={errors['password']} />
          <label>
            <Text>Assigned Shift</Text>
            <select style={{ width: '100%' }} value={shift} onChange={(event) => setShift(event.target.value as Shift)} required>
              <option value="morning">Morning, 06:00–14:00</option>
              <option value="afternoon">Afternoon, 14:00–22:00</option>
            </select>
          </label>
          <Button type="submit" label="Create Worker credential" variant="primary" isLoading={creating.phase === 'loading'} width="100%" />
          <Text style={wrapStyle}>{status}</Text>
        </VStack>
      </form>
    </Card>
  );
}
