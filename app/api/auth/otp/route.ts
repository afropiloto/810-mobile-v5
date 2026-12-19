import {NextRequest, NextResponse} from 'next/server';
import {
  checkRateLimit,
  createEmailOtpChallenge,
  getClientIp,
  isSameOriginPost,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(`otp-ip:${clientIp}`, 10, 5 * 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Too many code requests. Please wait a few minutes.'},
      {status: 429}
    );
  }

  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const handleHint =
      typeof body.handle === 'string' ? body.handle.trim() : undefined;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        {ok: false, error: 'Enter a valid email address.'},
        {status: 400}
      );
    }

    if (!checkRateLimit(`otp-email:${email}`, 5, 5 * 60_000)) {
      return NextResponse.json(
        {ok: false, error: 'Too many codes sent to this email. Try again soon.'},
        {status: 429}
      );
    }

    const {code, expiresAt} = createEmailOtpChallenge(email, handleHint);
    const resendApiKey = process.env.RESEND_API_KEY;
    const emailFrom = process.env.EMAIL_FROM || '810 Auth <noreply@810.app>';

    if (resendApiKey) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      try {
        const sendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: emailFrom,
            to: [email],
            subject: `Your 810 verification code: ${code}`,
            text: `Enter ${code} in 810 to verify your account. This code expires in 10 minutes.`,
          }),
          signal: controller.signal,
        });
        if (sendRes.ok) {
          return NextResponse.json({
            ok: true,
            delivery: 'email',
            expiresAt,
          });
        }
      } catch {
        // Fall through to beta verification hint below if email provider fails
      } finally {
        clearTimeout(timeoutId);
      }
    }

    const allowBetaPreview =
      process.env.ALLOW_BETA_OTP_PREVIEW === 'true' ||
      (process.env.NODE_ENV !== 'production' &&
        process.env.REQUIRE_VERIFIED_AUTH !== 'true');

    if (!allowBetaPreview) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Email delivery is not configured yet. Set RESEND_API_KEY in server secrets.',
        },
        {status: 503}
      );
    }

    return NextResponse.json({
      ok: true,
      delivery: 'beta_preview',
      previewCode: code,
      expiresAt,
    });
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}
