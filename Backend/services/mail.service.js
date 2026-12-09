const dns = require("dns");
const { createTransport } = require("nodemailer");

async function resolveSmtpHost(host) {
  try {
    await dns.promises.lookup(host);
    return { connectHost: host, servername: host };
  } catch {
    // Fallback to public DNS if the local system DNS fails to resolve the mail host
    const resolver = new dns.Resolver();
    resolver.setServers(["8.8.8.8", "1.1.1.1"]);
    const addresses = await new Promise((resolve, reject) => {
      resolver.resolve4(host, (err, addrs) => (err ? reject(err) : resolve(addrs)));
    });
    return { connectHost: addresses[0], servername: host };
  }
}

async function getTransport() {
  const host = process.env.SMTP_HOST || "mail.iecloudbase.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === "true"
      : port === 465;

  const { connectHost, servername } = await resolveSmtpHost(host);

  const transportConfig = {
    host: connectHost,
    port,
    secure,
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
    tls: {
      servername,
      ...(process.env.SMTP_TLS_REJECT_UNAUTHORIZED === "false" ||
      (host === "mail.iecloudbase.com" && process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== "true")
        ? { rejectUnauthorized: false }
        : {}),
    },
  };

  return createTransport(transportConfig);
}

const sendMail = async (to, subject, html) => {
  if (
    !process.env.MAIL_USER ||
    process.env.MAIL_USER.startsWith("<") ||
    !process.env.MAIL_PASS ||
    process.env.MAIL_PASS.startsWith("<")
  ) {
    throw new Error(
      "Mail credentials (MAIL_USER / MAIL_PASS) are not configured in Backend/.env"
    );
  }

  const transport = await getTransport();
  const from = process.env.MAIL_FROM || `ieRide <${process.env.MAIL_USER}>`;

  const info = await transport.sendMail({
    from,
    to,
    subject,
    html,
  });
  console.log("Email sent:", info.messageId);
  return info;
};

module.exports = {
  sendMail,
};
