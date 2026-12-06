const nodemailer = require('nodemailer');
const { env, isMailConfigured } = require('../config/env');

let cachedTransporter = null;

function getTransporter() {
  if (!isMailConfigured()) {
    const error = new Error('Gmail SMTP credentials (GMAIL_USER / GMAIL_APP_PASSWORD) are not configured on the server.');
    error.statusCode = 503;
    error.code = 'MAIL_NOT_CONFIGURED';
    throw error;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: {
        user: env.gmailUser,
        pass: env.gmailAppPassword,
      },
    });
  }

  return cachedTransporter;
}

async function sendOtpEmail({ to, code, purpose, lang = 'fa' }) {
  const transporter = getTransporter();
  const isReset = purpose === 'RESET_PASSWORD';
  const subject =
    lang === 'en'
      ? isReset
        ? 'Porsino | 6-Digit Password Reset Code'
        : 'Porsino | 6-Digit Gmail Login Code'
      : isReset
        ? 'پرسینو | کد ۶ رقمی بازیابی رمز عبور'
        : 'پرسینو | کد ۶ رقمی ورود با جیمیل';

  const actionFa = isReset ? 'بازیابی رمز عبور' : 'ورود امن به حساب کاربری';
  const actionEn = isReset ? 'password reset' : 'secure sign-in';

  const html = `
  <div style="font-family:Tahoma,Arial,sans-serif;max-width:520px;margin:24px auto;padding:24px;border-radius:16px;background:#0f172a;color:#f8fafc;border:1px solid rgba(94,234,212,0.28);">
    <div style="text-align:center;margin-bottom:20px;">
      <span style="display:inline-block;padding:6px 14px;border-radius:999px;background:rgba(15,118,110,0.35);color:#5eead4;font-weight:bold;font-size:13px;">Porsino • پرسینو</span>
    </div>
    <div dir="rtl" style="text-align:right;line-height:1.8;">
      <h2 style="margin:0 0 8px;font-size:18px;color:#5eead4;">کد تایید برای ${actionFa}</h2>
      <p style="margin:0 0 16px;font-size:14px;color:#cbd5e1;">این کد ۶ رقمی تا <strong>۵ دقیقه</strong> معتبر است. لطفاً آن را در اختیار هیچ‌کس قرار ندهید:</p>
    </div>
    <div style="text-align:center;margin:20px 0;padding:16px;border-radius:12px;background:rgba(255,255,255,0.06);border:1px dashed rgba(94,234,212,0.45);letter-spacing:10px;font-size:32px;font-weight:800;color:#ffffff;">
      ${code}
    </div>
    <div dir="ltr" style="text-align:left;line-height:1.6;border-top:1px solid rgba(255,255,255,0.1);padding-top:14px;margin-top:16px;">
      <p style="margin:0;font-size:13px;color:#cbd5e1;">Your 6-digit verification code for <strong>${actionEn}</strong> expires in <strong>5 minutes</strong>. If you did not request this email, please ignore it.</p>
    </div>
  </div>
  `;

  const text = `Porsino (${actionEn}) verification code: ${code}. Valid for 5 minutes.`;

  await transporter.sendMail({
    from: `"${env.mailFromName}" <${env.gmailUser}>`,
    to,
    subject,
    text,
    html,
  });
}

module.exports = { sendOtpEmail };
