import { defineConfig } from 'vitest/config';

/** Security rules, run against the local Firestore emulator (needs Java). Never touches the live database. */
export default defineConfig({ test: { include: ['tests/rules.test.ts'] } });
