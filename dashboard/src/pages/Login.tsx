import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useToast } from '@astryxdesign/core/Toast';
import { VStack } from '@astryxdesign/core/VStack';
import { useLocation, useNavigate } from 'react-router';
import { api, getToken } from '../api.ts';
import { FieldError, toMessage, type ActionPhase } from '../ui.tsx';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phase, setPhase] = useState<ActionPhase>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    if (getToken()) navigate(from, { replace: true });
  }, [from, navigate]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!username.trim()) return setError('Enter the Owner username to sign in.');
    if (!password) return setError('Enter the Owner password to sign in.');
    setPhase('loading');
    try {
      await api.signIn(username.trim(), password);
      setPassword('');
      setPhase('success');
      toast({ body: 'Signed in as Owner.' });
      navigate(from, { replace: true });
    } catch (cause) {
      setPhase('error');
      const message = toMessage(cause);
      setError(message);
      toast({ body: message, type: 'error' });
    }
  }

  return (
    <Card maxWidth={440}>
      <form onSubmit={(event) => void signIn(event)}>
        <VStack gap={2}>
          <Heading level={1}>Owner sign-in</Heading>
          <TextInput label="Owner username" value={username} onChange={setUsername} isRequired width="100%" />
          <FieldError message={error} />
          <TextInput label="Password" type="password" value={password} onChange={setPassword} isRequired width="100%" />
          <Button type="submit" label="Sign in" variant="primary" isLoading={phase === 'loading'} width="100%" />
        </VStack>
      </form>
    </Card>
  );
}
