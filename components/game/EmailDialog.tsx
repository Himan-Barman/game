'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Field, TextInput } from '@/components/ui';

export function EmailDialog({ sent, verified, error, onRequest, onConfirm, onClose }: {
  sent: boolean; verified: string; error: string;
  onRequest: (email: string) => void; onConfirm: (code: string) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="email-dialog" onClose={onClose} aria-labelledby="email-title">
    <h2 id="email-title">{verified ? 'Email verified' : 'Verify your email'}</h2>
    {verified ? <p>{verified}</p> : <form onSubmit={event => {
      event.preventDefault();
      if (sent) onConfirm(code); else onRequest(email);
    }}>
      {sent ? <Field label="Enter the six-digit code from your email" htmlFor="verify-code">
        <TextInput id="verify-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value)} />
      </Field> : <Field label="Email address" htmlFor="verify-email">
        <TextInput id="verify-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
      </Field>}
      <Button type="submit">{sent ? 'Verify code' : 'Email me a code'}</Button>
    </form>}
    {error && <p role="alert">{error}</p>}
    <Button variant="quiet" onClick={() => ref.current?.close()}>Close</Button>
  </dialog>;
}
