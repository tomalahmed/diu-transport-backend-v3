const nodemailer = require('nodemailer');

function mailFrom() {
  return (process.env.MAIL_FROM || process.env.SMTP_USER || '').trim();
}

function brevoKey() {
  return (process.env.BREVO_API_KEY || '').trim();
}

function smtpPassword() {
  return String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
}

function isSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_HOST.trim()
    && process.env.SMTP_USER && process.env.SMTP_USER.trim()
    && smtpPassword()
    && mailFrom(),
  );
}

function isMailConfigured() {
  return Boolean(brevoKey() || isSmtpConfigured());
}

function mailFailure(error) {
  const detail = error && error.message ? error.message : 'unknown mail error';
  console.error('verification mail failed:', detail);
  const wrapped = new Error('Could not send the verification email');
  wrapped.status = error && error.status === 503 ? 503 : 502;
  wrapped.cause = error;
  return wrapped;
}

/**
 * Brevo's HTTPS API works on Render's free plan, which blocks SMTP ports 25, 465, and 587.
 */
async function sendWithBrevo(email, code) {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': brevoKey(),
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { email: mailFrom() },
      to: [{ email }],
      subject: 'DIU Transport Tracker verification code',
      textContent: `Your DIU Transport Tracker verification code is ${code}. It expires in 15 minutes.`,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    const error = new Error(`Brevo rejected the verification email (${response.status}): ${body.slice(0, 240)}`);
    error.status = 502;
    throw error;
  }
}

async function sendWithSmtp(email, code) {
  const port = Number(process.env.SMTP_PORT) || 587;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST.trim(),
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: {
      user: process.env.SMTP_USER.trim(),
      pass: smtpPassword(),
    },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });

  await transporter.sendMail({
    from: mailFrom(),
    to: email,
    subject: 'DIU Transport Tracker verification code',
    text: `Your DIU Transport Tracker verification code is ${code}. It expires in 15 minutes.`,
  });
}

/**
 * Send a verification code, or log it when mail is unset outside production.
 * Throws an error with status 503 when production has no mail transport.
 * Never returns the code.
 */
async function sendVerificationCode(email, code) {
  if (!isMailConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      const error = new Error('Mail is not configured');
      error.status = 503;
      throw error;
    }

    console.log(`Verification code for ${email}: ${code}`);
    return;
  }

  try {
    if (brevoKey()) {
      await sendWithBrevo(email, code);
      return;
    }
    await sendWithSmtp(email, code);
  } catch (error) {
    throw mailFailure(error);
  }
}

module.exports = { isMailConfigured, isSmtpConfigured, sendVerificationCode };
