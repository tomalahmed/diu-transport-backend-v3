const nodemailer = require('nodemailer');

function mailFrom() {
  return (process.env.MAIL_FROM || process.env.SMTP_USER || '').trim();
}

function isSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_HOST.trim()
    && process.env.SMTP_USER && process.env.SMTP_USER.trim()
    && process.env.SMTP_PASS && String(process.env.SMTP_PASS).trim()
    && mailFrom(),
  );
}

/**
 * Send a verification code, or log it when SMTP is unset outside production.
 * Throws an error with status 503 when production has no SMTP.
 * Never returns the code.
 */
async function sendVerificationCode(email, code) {
  if (!isSmtpConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      const error = new Error('SMTP is not configured');
      error.status = 503;
      throw error;
    }

    console.log(`Verification code for ${email}: ${code}`);
    return;
  }

  const port = Number(process.env.SMTP_PORT) || 587;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST.trim(),
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: {
      user: process.env.SMTP_USER.trim(),
      pass: process.env.SMTP_PASS,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });

  try {
    await transporter.sendMail({
      from: mailFrom(),
      to: email,
      subject: 'DIU Transport Tracker verification code',
      text: `Your DIU Transport Tracker verification code is ${code}. It expires in 15 minutes.`,
    });
  } catch (error) {
    console.error('SMTP send failed:', error && error.message ? error.message : error);
    const wrapped = new Error('Could not send the verification email');
    wrapped.status = 502;
    throw wrapped;
  }
}

module.exports = { isSmtpConfigured, sendVerificationCode };
