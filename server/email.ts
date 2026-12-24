export interface EmailSendResult {
  ok: boolean;
  error?: string;
}

export function isOtpEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.OTP_FROM_EMAIL?.trim());
}

export async function sendAdminOtpEmail(
  toEmail: string,
  code: string,
  brandName = 'Mighty Product',
): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.OTP_FROM_EMAIL?.trim();

  if (!apiKey || !from) {
    return {
      ok: false,
      error:
        'Email OTP delivery is not configured. Set RESEND_API_KEY and OTP_FROM_EMAIL on the server.',
    };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [toEmail],
        subject: `${brandName} Admin Verification Code`,
        text: `Your ${brandName} Admin Studio verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not request this sign-in, please change your admin password immediately.`,
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error('Resend OTP delivery failed:', res.status, detail.slice(0, 300));
      return {
        ok: false,
        error: 'Could not send verification email right now. Please try again shortly.',
      };
    }

    return { ok: true };
  } catch (err) {
    console.error('Resend OTP network error:', err);
    return {
      ok: false,
      error: 'Unable to contact email delivery service.',
    };
  }
}
