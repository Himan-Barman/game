import { describe, expect, it } from 'vitest';
import { buildEmail } from './email-template';

describe('account email templates',()=>{
  it('renders a legible verification code and a plain-text fallback',()=>{
    const message=buildEmail('signup','https://smartcampuss.online','123456');
    expect(message.subject).toContain('sign up code');
    expect(message.html).toContain('123456');
    expect(message.html).toContain('background:#0b0f13');
    expect(message.html).toContain('Your verification code');
    expect(message.text).toContain('123456');
    expect(message.text).toContain('10 minutes');
  });
  it('escapes profile names in welcome mail and includes the game link',()=>{
    const message=buildEmail('welcome','https://smartcampuss.online','',`<script>alert('x')</script>`);
    expect(message.html).not.toContain('<script>');
    expect(message.html).toContain('&lt;script&gt;');
    expect(message.html).toContain('https://smartcampuss.online/play/ludo?mode=online');
  });
  it('sends a single-use reset link with a plain-text version',()=>{
    const message=buildEmail('reset','https://smartcampuss.online','a_test_token');
    expect(message.html).toContain('Reset password');
    expect(message.text).toContain('/reset-password#token=a_test_token');
    expect(message.text).toContain('30 minutes');
  });
});
