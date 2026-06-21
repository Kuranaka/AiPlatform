import net from "node:net";
import tls from "node:tls";

import { prisma } from "@/lib/prisma";

type DispatchResult = {
  sent: number;
  failed: number;
  skipped: number;
};

function deliveryText(delivery: {
  notification?: { title: string; body: string; actionHref: string | null } | null;
  notificationChannel: { name: string; target: string };
}) {
  const notification = delivery.notification;
  if (!notification) {
    return `AI Enablement Cloud notification for ${delivery.notificationChannel.target}`;
  }

  return [notification.title, notification.body, notification.actionHref ? `確認: ${notification.actionHref}` : null]
    .filter(Boolean)
    .join("\n");
}

function webhookPayload(delivery: {
  channelType: string;
  payload: unknown;
  notification?: { title: string; body: string; actionHref: string | null } | null;
  notificationChannel: { name: string; target: string };
}) {
  const text = deliveryText(delivery);
  return {
    text,
    channelType: delivery.channelType,
    target: delivery.notificationChannel.target,
    notification: delivery.notification
      ? {
          title: delivery.notification.title,
          body: delivery.notification.body,
          actionHref: delivery.notification.actionHref,
        }
      : null,
    payload: delivery.payload,
  };
}

function encodeHeader(value: string) {
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function emailTargets(value: string) {
  return value
    .split(/[,\s;]+/)
    .map((target) => target.trim())
    .filter(Boolean);
}

function smtpConfig(secretRef?: string | null) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? "587");
  const user = process.env.SMTP_USER;
  const password = secretRef ? process.env[secretRef] : process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM ?? user;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  if (!host || !Number.isFinite(port) || port <= 0 || !from) {
    return null;
  }

  return { host, port, user, password, from, secure };
}

class SmtpConnection {
  private buffer = "";
  private pending: (() => void)[] = [];

  constructor(private socket: net.Socket | tls.TLSSocket) {
    this.socket.setEncoding("utf8");
    this.socket.on("data", (chunk) => {
      this.buffer += chunk;
      this.pending.splice(0).forEach((resolve) => resolve());
    });
  }

  private waitForData() {
    return new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => {
        cleanup();
        reject(error);
      };
      const cleanup = () => {
        this.socket.off("error", onError);
        this.pending = this.pending.filter((item) => item !== onData);
      };
      const onData = () => {
        cleanup();
        resolve();
      };
      this.socket.once("error", onError);
      this.pending.push(onData);
    });
  }

  private responseReady() {
    const lines = this.buffer.split(/\r?\n/);
    const completeIndex = lines.findIndex((line) => /^\d{3} /.test(line));
    return completeIndex >= 0 ? completeIndex : -1;
  }

  async readResponse() {
    while (this.responseReady() < 0) {
      await this.waitForData();
    }

    const lines = this.buffer.split(/\r?\n/);
    const completeIndex = this.responseReady();
    const responseLines = lines.slice(0, completeIndex + 1);
    this.buffer = lines.slice(completeIndex + 1).join("\r\n");
    const lastLine = responseLines.at(-1) ?? "";
    const code = Number(lastLine.slice(0, 3));
    return { code, text: responseLines.join("\n") };
  }

  write(value: string) {
    this.socket.write(value);
  }

  detachSocket() {
    this.socket.removeAllListeners("data");
    return this.socket;
  }

  async command(value: string, expected: number[]) {
    this.write(`${value}\r\n`);
    const response = await this.readResponse();
    if (!expected.includes(response.code)) {
      throw new Error(`SMTP command failed (${value}): ${response.text}`);
    }
    return response;
  }

  close() {
    this.socket.end();
  }
}

function connectSmtp(host: string, port: number, secure: boolean) {
  return new Promise<net.Socket | tls.TLSSocket>((resolve, reject) => {
    const socket = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy(new Error("SMTP connection timed out"));
    }, 15000);
    const readyEvent = secure ? "secureConnect" : "connect";
    socket.once(readyEvent, () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function sendSmtpEmail({
  to,
  subject,
  body,
  secretRef,
}: {
  to: string[];
  subject: string;
  body: string;
  secretRef?: string | null;
}) {
  const config = smtpConfig(secretRef);
  if (!config) {
    throw new Error("SMTP_HOST, SMTP_PORT, and SMTP_FROM or SMTP_USER must be configured");
  }
  if (config.user && !config.password) {
    throw new Error(secretRef ? `Environment variable ${secretRef} is not set` : "SMTP_PASS is not set");
  }

  let connection = new SmtpConnection(await connectSmtp(config.host, config.port, config.secure));
  await connection.readResponse();
  await connection.command(`EHLO ${process.env.SMTP_HELO_HOST ?? "localhost"}`, [250]);

  if (!config.secure && process.env.SMTP_STARTTLS !== "false") {
    await connection.command("STARTTLS", [220]);
    const secureSocket = tls.connect({ socket: connection.detachSocket(), servername: config.host });
    connection = new SmtpConnection(secureSocket);
    await new Promise<void>((resolve, reject) => {
      secureSocket.once("secureConnect", resolve);
      secureSocket.once("error", reject);
    });
    await connection.command(`EHLO ${process.env.SMTP_HELO_HOST ?? "localhost"}`, [250]);
  }

  if (config.user && config.password) {
    const auth = Buffer.from(`\0${config.user}\0${config.password}`, "utf8").toString("base64");
    await connection.command(`AUTH PLAIN ${auth}`, [235]);
  }

  await connection.command(`MAIL FROM:<${config.from}>`, [250]);
  for (const recipient of to) {
    await connection.command(`RCPT TO:<${recipient}>`, [250, 251]);
  }
  await connection.command("DATA", [354]);

  const message = [
    `From: ${config.from}`,
    `To: ${to.join(", ")}`,
    `Subject: ${encodeHeader(subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    body,
  ]
    .join("\r\n")
    .replace(/^\./gm, "..");

  connection.write(`${message}\r\n.\r\n`);
  const dataResponse = await connection.readResponse();
  if (dataResponse.code !== 250) {
    throw new Error(`SMTP DATA failed: ${dataResponse.text}`);
  }
  await connection.command("QUIT", [221]);
  connection.close();
}

export async function dispatchNotificationDeliveries({
  organizationId,
  limit = 20,
}: {
  organizationId: string;
  limit?: number;
}): Promise<DispatchResult> {
  const deliveries = await prisma.notificationDelivery.findMany({
    where: {
      organizationId,
      status: { in: ["queued", "failed"] },
    },
    include: {
      notification: true,
      notificationChannel: true,
    },
    orderBy: { createdAt: "asc" },
    take: Math.min(Math.max(limit, 1), 50),
  });

  const result: DispatchResult = { sent: 0, failed: 0, skipped: 0 };

  for (const delivery of deliveries) {
    const channel = delivery.notificationChannel;

    if (!channel.enabled) {
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: { status: "skipped", errorMessage: "Notification channel is disabled" },
      });
      result.skipped += 1;
      continue;
    }

    if (!channel.secretRef) {
      if (channel.channelType === "email") {
        const recipients = emailTargets(channel.target);
        if (recipients.length === 0) {
          await prisma.notificationDelivery.update({
            where: { id: delivery.id },
            data: { status: "failed", errorMessage: "Email target is not set" },
          });
          result.failed += 1;
          continue;
        }

        try {
          await sendSmtpEmail({
            to: recipients,
            subject: delivery.notification?.title ?? "AI Enablement Cloud notification",
            body: deliveryText(delivery),
            secretRef: channel.secretRef,
          });
          await prisma.notificationDelivery.update({
            where: { id: delivery.id },
            data: { status: "sent", errorMessage: null, deliveredAt: new Date() },
          });
          result.sent += 1;
        } catch (error) {
          await prisma.notificationDelivery.update({
            where: { id: delivery.id },
            data: {
              status: "failed",
              errorMessage: error instanceof Error ? error.message : "Unknown email dispatch error",
            },
          });
          result.failed += 1;
        }
        continue;
      }

      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: { status: "failed", errorMessage: "secretRef is not set" },
      });
      result.failed += 1;
      continue;
    }

    if (channel.channelType === "email") {
      const recipients = emailTargets(channel.target);
      if (recipients.length === 0) {
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: { status: "failed", errorMessage: "Email target is not set" },
        });
        result.failed += 1;
        continue;
      }

      try {
        await sendSmtpEmail({
          to: recipients,
          subject: delivery.notification?.title ?? "AI Enablement Cloud notification",
          body: deliveryText(delivery),
          secretRef: channel.secretRef,
        });
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: { status: "sent", errorMessage: null, deliveredAt: new Date() },
        });
        result.sent += 1;
      } catch (error) {
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: {
            status: "failed",
            errorMessage: error instanceof Error ? error.message : "Unknown email dispatch error",
          },
        });
        result.failed += 1;
      }
      continue;
    }

    const webhookUrl = process.env[channel.secretRef];
    if (!webhookUrl) {
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: { status: "failed", errorMessage: `Environment variable ${channel.secretRef} is not set` },
      });
      result.failed += 1;
      continue;
    }

    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(webhookPayload(delivery)),
      });

      if (!response.ok) {
        const message = await response.text();
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: {
            status: "failed",
            errorMessage: `Webhook responded ${response.status}: ${message.slice(0, 500)}`,
          },
        });
        result.failed += 1;
        continue;
      }

      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: { status: "sent", errorMessage: null, deliveredAt: new Date() },
      });
      result.sent += 1;
    } catch (error) {
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: "failed",
          errorMessage: error instanceof Error ? error.message : "Unknown webhook dispatch error",
        },
      });
      result.failed += 1;
    }
  }

  return result;
}
