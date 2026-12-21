// Authored by Hussain Abdullah
// services/backend/src/services/email.service.ts
//
// Outgoing account email (FR-037 step 10: "confirms the recovery on screen
// and sends a confirmation email").
//
// Transport: when MAIL_WEBHOOK_URL is set, each message is POSTed there as
// JSON { to, subject, text } (an SMTP relay or mail API sits behind it). When
// it is not set — local development and the demo — the message goes to the
// in-process outbox below and a one-line notice to the console. The notice
// carries the subject and account ID only, never the address (NFR-010).

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  /** Account the message is about — for logs and tests, never sent. */
  userId: string;
}

const OUTBOX_LIMIT = 50;

class EmailService {
  /** Messages handled without a transport, newest last. Read by tests. */
  readonly outbox: OutgoingEmail[] = [];

  async send(message: OutgoingEmail): Promise<{ delivered: boolean }> {
    const webhook = process.env.MAIL_WEBHOOK_URL;
    if (!webhook) {
      this.outbox.push(message);
      if (this.outbox.length > OUTBOX_LIMIT) this.outbox.shift();
      if (process.env.NODE_ENV !== "test") {
        console.info(
          `[mail] (no MAIL_WEBHOOK_URL, kept in outbox) "${message.subject}" for account ${message.userId}`,
        );
      }
      return { delivered: false };
    }

    const res = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: message.to,
        subject: message.subject,
        text: message.text,
      }),
    });
    if (!res.ok) throw new Error(`Mail transport answered ${res.status}`);
    return { delivered: true };
  }
}

export const emailService = new EmailService();
