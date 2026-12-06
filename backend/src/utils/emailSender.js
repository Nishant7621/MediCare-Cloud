const { SendEmailCommand } = require('@aws-sdk/client-ses');
const nodemailer = require('nodemailer');
const { sesClient } = require('../config/aws');

const sendViaSmtp = async ({ to, subject, text, from }) => {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) {
    return { sent: false, provider: 'none' };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: false,
    auth: { user, pass }
  });

  await transporter.sendMail({
    from: from || user,
    to,
    subject,
    text
  });

  return { sent: true, provider: 'smtp' };
};

const sendEmail = async ({ to, subject, text }) => {
  const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
  if (!to || !from) {
    return { sent: false, provider: 'skipped' };
  }

  try {
    await sesClient.send(
      new SendEmailCommand({
        Source: from,
        Destination: { ToAddresses: [to] },
        Message: {
          Subject: { Data: subject },
          Body: { Text: { Data: text } }
        }
      })
    );
    return { sent: true, provider: 'ses' };
  } catch (sesError) {
    try {
      return await sendViaSmtp({ to, subject, text, from });
    } catch (smtpError) {
      console.warn('Email delivery failed (SES & SMTP):', sesError.message, smtpError.message);
      return { sent: false, provider: 'failed', error: sesError.message };
    }
  }
};

module.exports = {
  sendEmail,
  sendViaSmtp
};
