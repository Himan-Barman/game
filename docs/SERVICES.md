# External services

Resend email delivery requires a verified domain, a sending-only key, and `RESEND_API_KEY` plus `RESEND_FROM` in the host's private `.env`. Add the exact DNS records Resend provides. Preserve existing GoDaddy MX and Brevo records. A separate return-path label such as `resend` avoids changing the existing `send` mail configuration. Test a real verification and reset email after configuration. [Resend verification instructions](https://resend.com/docs/dashboard/domains/introduction).

Voice uses peer-to-peer WebRTC for up to six players. Set `TURN_URL` and `TURN_SECRET` for a compatible shared-secret TURN server when voice must work behind restrictive networks. The microphone stays off until the player enables it. Synthetic browser tests do not prove real-device or cross-network voice quality.

No public endpoint grants admin rights. After verifying a trusted account, promote it through the database console: `UPDATE users SET role='admin' WHERE username='YOUR_USERNAME' AND verified_at IS NOT NULL;`. All moderation actions are role checked and audited.

Google OAuth, other games, and multi-instance room routing are not enabled in this release.
