/** Tells when a usage limit that was reached is lifted. */
export class AvailabilityTracker {
  private last: boolean | null = null;

  /** Returns true when usage goes from blocked to available. Null means unknown and is ignored. */
  update(available: boolean | null): boolean {
    if (available === null) return false;
    const recovered = this.last === false && available;
    this.last = available;
    return recovered;
  }
}
