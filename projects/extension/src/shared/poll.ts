import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

// Right after sign-in or unlock, the services and the network can take a while to be ready.
const STARTUP_SECONDS = 2 * 60;
const STARTUP_RETRY_SECONDS = 10;

interface PollOptions<T> {
  readonly intervalSeconds: number;
  readonly read: (cancellable: Gio.Cancellable) => Promise<T>;
  /** Whether the result needs no early retry during the startup. */
  readonly isReady: (result: T) => boolean;
  readonly onResult: (result: T) => void;
  readonly onError: (error: unknown) => void;
}

/**
 * Repeats a reading, one at a time, from the first interval on: call `refresh()` for an immediate
 * one. During the startup, a reading that fails or is not ready is retried sooner. Nothing is
 * reported once a reading is cancelled.
 */
export class Poll<T> {
  private readonly startupEnd = monotonicSeconds() + STARTUP_SECONDS;
  private readonly timer: number;
  private retryTimer: number | null = null;
  private current: Gio.Cancellable | null = null;

  constructor(private readonly options: PollOptions<T>) {
    this.timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, options.intervalSeconds, () => {
      this.refresh();
      return GLib.SOURCE_CONTINUE;
    });
  }

  /** Reads now, unless a reading is already under way. */
  refresh(): void {
    if (!this.current) void this.run();
  }

  /** Drops the reading under way, if any, and starts a new one. */
  restart(): void {
    this.cancel();
    this.refresh();
  }

  destroy(): void {
    GLib.source_remove(this.timer);
    this.clearRetry();
    this.cancel();
  }

  private cancel(): void {
    const cancellable = this.current;
    this.current = null;
    cancellable?.cancel();
  }

  private async run(): Promise<void> {
    const cancellable = new Gio.Cancellable();
    this.current = cancellable;
    this.clearRetry();
    let ready = false;
    try {
      const result = await this.options.read(cancellable);
      if (cancellable.is_cancelled()) return;
      ready = this.options.isReady(result);
      this.options.onResult(result);
    } catch (error) {
      if (!cancellable.is_cancelled()) this.options.onError(error);
    } finally {
      if (this.current === cancellable) {
        this.current = null;
        if (!ready) this.retryDuringStartup();
      }
    }
  }

  private retryDuringStartup(): void {
    if (monotonicSeconds() + STARTUP_RETRY_SECONDS > this.startupEnd) return;
    this.retryTimer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, STARTUP_RETRY_SECONDS, () => {
      this.retryTimer = null;
      this.refresh();
      return GLib.SOURCE_REMOVE;
    });
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) GLib.source_remove(this.retryTimer);
    this.retryTimer = null;
  }
}

const monotonicSeconds = () => GLib.get_monotonic_time() / 1_000_000;
