import { ConsoleLogger, LogLevel } from '@nestjs/common';
import { redact } from './redact';

/**
 * A ConsoleLogger that runs every logged object through `redact` first, so
 * structured log entries can never carry secret-ish fields to stdout.
 */
export class RedactingLogger extends ConsoleLogger {
  protected printMessages(
    messages: unknown[],
    context?: string,
    logLevel?: LogLevel,
    writeStreamType?: 'stdout' | 'stderr',
  ): void {
    const safe = messages.map((m) =>
      typeof m === 'object' && m !== null ? redact(m) : m,
    );
    super.printMessages(safe, context, logLevel, writeStreamType);
  }
}
