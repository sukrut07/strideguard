import type { Reading } from "../workspace/detector";
export class ReadingWindow {
  private rows: Reading[] = [];
  private cursor = 0;
  latest(limit = 120) {
    const size = this.rows.length;
    const count = Math.min(limit, size);
    return Array.from(
      { length: count },
      (_, i) => this.rows[(this.cursor + size - count + i) % size],
    );
  }
  push(r: Reading) {
    const old = this.rows[0];
    if (old && (old.width !== r.width || old.height !== r.height)) {
      this.rows = [];
      this.cursor = 0;
    }
    this.rows[this.cursor] = r;
    this.cursor = (this.cursor + 1) % 120;
  }
}
