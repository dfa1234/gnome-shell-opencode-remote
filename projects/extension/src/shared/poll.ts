import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

interface PollOptions<T> {
  readonly intervalSeconds: number;
  readonly read: (cancellable: Gio.Cancellable) => Promise<T>;
  readonly onResult: (result: T) => void;
  readonly onError: (error: unknown) => void;
}

/**
 * Repeats a reading, one at a time, from the first interval on: call `refresh()` for an immediate
 * one. Nothing is reported once a reading is cancelled.
 */
export class Poll<T> {
  private readonly timer: number;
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
    try {
      const result = await this.options.read(cancellable);
      if (!cancellable.is_cancelled()) this.options.onResult(result);
    } catch (error) {
      if (!cancellable.is_cancelled()) this.options.onError(error);
    } finally {
      if (this.current === cancellable) this.current = null;
    }
  }
}
