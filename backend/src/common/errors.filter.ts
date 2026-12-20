import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';

export const GENERIC_ERROR = 'Something went wrong. Please try again.';
export const TOO_MANY = 'Too many attempts. Please wait a minute and try again.';

// Nest's own texts for a status ("Not Found", "Unauthorized", "Cannot PUT /v1/...", "ThrottlerException: ...").
const FRAMEWORK = /^(Cannot (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) \/|ThrottlerException|Bad Request|Unauthorized|Forbidden|Not Found|Conflict|Too Many Requests|Internal Server Error|Payload Too Large|Unsupported Media Type|Method Not Allowed)/i;

/**
 * Every error leaves the server as { statusCode, message, friendly }. The app shows `message` only when
 * `friendly` is true, which this filter sets just for sentences we wrote for people (a 4xx such as "You posted
 * this event."). Database failures, bugs and Nest's own texts are logged here and sent as a generic message.
 */
@Catch()
export class SafeErrorsFilter implements ExceptionFilter {
  private readonly log = new Logger('Errors');

  catch(err: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status = err instanceof HttpException ? err.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const send = (message: string, friendly: boolean) => res.status(status).json({ statusCode: status, message, friendly });

    if (!(err instanceof HttpException) || status >= 500) {
      this.log.error(err instanceof Error ? err.stack ?? err.message : String(err));
      return send(GENERIC_ERROR, false);
    }
    if (status === HttpStatus.TOO_MANY_REQUESTS) return send(TOO_MANY, true);
    const body = err.getResponse();
    const msg = typeof body === 'string' ? body : (body as { message?: unknown }).message;
    if (typeof msg === 'string' && msg && !FRAMEWORK.test(msg)) return send(msg, true);
    this.log.warn(`${status} ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
    return send(GENERIC_ERROR, false);
  }
}
