import { Injectable } from '@nestjs/common';

/** Cấp `eid` runtime 1, 2, 3… trong tiến trình; không bao giờ dùng lại (D-32). */
@Injectable()
export class EidAllocator {
  private last = 0;

  next(): number {
    this.last += 1;
    return this.last;
  }
}
