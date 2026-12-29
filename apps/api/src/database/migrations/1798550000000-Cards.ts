import { MigrationInterface, QueryRunner } from 'typeorm';

export class Cards1798550000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`ALTER TABLE work_orders ADD description text NOT NULL DEFAULT '',
      ADD revision integer NOT NULL DEFAULT 1`);
    await db.query(`CREATE INDEX orders_client ON work_orders ("organizationId","clientId","createdAt")`);
    await db.query(`CREATE TABLE order_events (
      id bigserial PRIMARY KEY, "orderId" uuid NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
      actor text NOT NULL, changes jsonb NOT NULL,
      "createdAt" timestamptz NOT NULL DEFAULT clock_timestamp())`);
    await db.query('CREATE INDEX events_order ON order_events ("orderId", id)');
  }

  async down(db: QueryRunner) {
    await db.query('DROP TABLE order_events');
    await db.query('DROP INDEX orders_client');
    await db.query('ALTER TABLE work_orders DROP description, DROP revision');
  }
}
