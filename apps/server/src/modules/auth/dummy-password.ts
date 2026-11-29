// Hash giả cho đăng nhập với tài khoản không tồn tại: vẫn chạy argon2id verify cùng tham số để thời gian phản hồi
// không lộ tài khoản có tồn tại hay không (DATABASE.md mục 12.1, TC-P1-AUTH-06). Sinh một lần lúc khởi động từ
// chuỗi ngẫu nhiên (không ai biết mật khẩu gốc), nên không có hằng nào trong code.
import { randomBytes } from 'node:crypto';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { hashPassword } from './password-hasher';

@Injectable()
export class DummyPasswordHash implements OnModuleInit {
  private value: Promise<string> | undefined;

  async onModuleInit(): Promise<void> {
    await this.get();
  }

  get(): Promise<string> {
    if (this.value === undefined) {
      const pending = hashPassword(randomBytes(24).toString('base64url'));
      this.value = pending;
      pending.catch(() => {
        if (this.value === pending) this.value = undefined; // lần sau thử lại
      });
    }
    return this.value;
  }
}
