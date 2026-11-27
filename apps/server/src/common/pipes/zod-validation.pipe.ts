// Validate body/params/query REST bằng schema zod `.strict()` của @dw/shared (PROTOCOL.md mục 10.1).
// Dùng: `@Body(new ZodValidationPipe(registerSchema)) body: RegisterBody`. Handler chỉ nhận object mới do zod tạo.
import type { PipeTransform } from '@nestjs/common';
import type { ZodTypeAny, output } from 'zod';
import { validationErrorFromZod } from '../errors/zod-fields';

export class ZodValidationPipe<TSchema extends ZodTypeAny> implements PipeTransform<unknown, output<TSchema>> {
  constructor(private readonly schema: TSchema) {}

  transform(value: unknown): output<TSchema> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data as output<TSchema>;
    throw validationErrorFromZod(result.error);
  }
}
