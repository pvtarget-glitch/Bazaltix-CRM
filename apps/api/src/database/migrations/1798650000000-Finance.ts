import { MigrationInterface, QueryRunner } from 'typeorm';

export class Finance1798650000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`CREATE TABLE finance_entries (
      "orderId" uuid NOT NULL REFERENCES work_orders(id),
      revision integer NOT NULL CHECK (revision > 0),
      kind text NOT NULL CHECK (kind IN ('price','payment','refund','expense','recovery')),
      amount integer NOT NULL CHECK (amount > 0 OR (amount = 0 AND kind='price')),
      day date NOT NULL,
      note varchar(240) NOT NULL,
      actor uuid NOT NULL REFERENCES masters(id),
      "createdAt" timestamptz NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY ("orderId", revision))`);
    await db.query('CREATE INDEX finance_day ON finance_entries(day)');
  }
  async down(db:QueryRunner) {
    await db.query('DROP TABLE finance_entries');
  }
}
