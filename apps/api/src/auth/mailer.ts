import type { Logger } from '@sanvad/server';
import { createTransport, type Transporter } from 'nodemailer';
import type { ApiConfig } from '../config.js';

/** Port for the one email the API sends itself. */
export interface Mailer {
  sendSignInCode(to: string, code: string): Promise<void>;
}
export const MAILER = Symbol('MAILER');

export class SmtpMailer implements Mailer {
  private readonly transport: Transporter;

  constructor(
    smtpUrl: string,
    private readonly from: string,
  ) {
    this.transport = createTransport(smtpUrl);
  }

  async sendSignInCode(to: string, code: string): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      to,
      subject: `${code} is your Sanvad sign-in code`,
      text: `Your Sanvad sign-in code is ${code}. It works for 5 minutes.\n\nIf you did not ask for it, you can ignore this email.`,
    });
  }
}

/** Prints the code for local work. Configuration requires SMTP in production. */
export class ConsoleMailer implements Mailer {
  constructor(private readonly logger: Logger) {}

  sendSignInCode(_to: string, code: string): Promise<void> {
    this.logger.info(`Sign-in code (local only): ${code}`);
    return Promise.resolve();
  }
}

export const createMailer = ({ mail }: ApiConfig, logger: Logger): Mailer =>
  mail.smtpUrl ? new SmtpMailer(mail.smtpUrl, mail.from) : new ConsoleMailer(logger);
