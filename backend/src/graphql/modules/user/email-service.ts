import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

const transport = process.env.MAIL_TRANSPORT ?? "ses";
const from = process.env.MAIL_FROM ?? "Kraken Mangas <no-reply@localhost>";
const frontendURL = process.env.FRONTEND_PUBLIC_URL ?? "http://localhost:3000";

const ses = new SESv2Client({ region: process.env.AWS_REGION ?? "us-east-1" });

async function sendEmail(to: string, subject: string, text: string, html: string) {
  if (transport === "console") {
    console.info(`[email:${to}] ${subject}\n${text}`);
    return;
  }
  if (transport !== "ses") throw new Error("MAIL_TRANSPORT inválido.");
  if (!process.env.MAIL_FROM) throw new Error("MAIL_FROM não configurado.");
  await ses.send(new SendEmailCommand({
    FromEmailAddress: from,
    Destination: { ToAddresses: [to] },
    Content: { Simple: { Subject: { Data: subject, Charset: "UTF-8" }, Body: { Text: { Data: text, Charset: "UTF-8" }, Html: { Data: html, Charset: "UTF-8" } } } },
  }));
}

async function sendPasswordResetEmail(to: string, token: string) {
  const link = `${frontendURL}/reset-password?token=${encodeURIComponent(token)}`;
  await sendEmail(to, "Redefinição de senha — Kraken Mangas", `Use este link para redefinir sua senha: ${link}\n\nO link expira em 15 minutos e pode ser usado uma única vez.`, `<p>Recebemos um pedido para redefinir sua senha.</p><p><a href="${link}">Redefinir minha senha</a></p><p>O link expira em 15 minutos e pode ser usado uma única vez.</p>`);
}

async function sendTwoFactorCode(to: string, code: string) {
  await sendEmail(to, "Seu código de segurança — Kraken Mangas", `Seu código de segurança é: ${code}\n\nEle expira em 10 minutos. Se você não solicitou este código, ignore esta mensagem.`, `<p>Seu código de segurança é:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p><p>Ele expira em 10 minutos.</p>`);
}

export { sendPasswordResetEmail, sendTwoFactorCode };
