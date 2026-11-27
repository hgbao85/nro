#!/usr/bin/env node
// `pnpm bootstrap` (P1-04; D-03, D-33). Tên `bootstrap` không trùng lệnh có sẵn nào của pnpm 9 (rủi ro R1-01),
// nên `pnpm bootstrap` luôn chạy script này. Quy trình chi tiết: ./run-bootstrap.mjs.
import { main } from './run-bootstrap.mjs';

process.exitCode = await main();
