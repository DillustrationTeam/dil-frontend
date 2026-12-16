import { type ILogger, LogLevel } from '@microsoft/signalr';

const isDev = process.env.NODE_ENV !== 'production';

/**
 * Shared SignalR logger.
 *
 * SignalR logs connection failures with console.error, which Next.js turns into
 * the red dev error overlay whenever the backend hub is not running locally.
 * In development those messages go to console.warn instead, so they stay visible
 * in DevTools without the overlay. Production keeps console.error.
 */
export const signalRLogger: ILogger = {
  log(level: LogLevel, message: string) {
    if (level < LogLevel.Warning || level === LogLevel.None) return;
    if (level >= LogLevel.Error && !isDev) {
      console.error(`[SignalR] ${message}`);
      return;
    }
    console.warn(`[SignalR] ${message}`);
  },
};
