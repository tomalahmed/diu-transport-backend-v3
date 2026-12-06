const nodemailer = require('nodemailer');

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_HOST.trim() && process.env.MAIL_FROM && process.env.MAIL_FROM.trim());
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
  const options = {
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
  };

  if (process.env.SMTP_USER) {
    options.auth = {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS || '',
    };
  }

  const transporter = nodemailer.createTransport(options);
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: email,
    subject: 'DIU Transport Tracker verification code',
    text: `Your DIU Transport Tracker verification code is ${code}. It expires in 15 minutes.`,
  });
}

module.exports = { isSmtpConfigured, sendVerificationCode };
