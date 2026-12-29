import { MigrationInterface, QueryRunner } from 'typeorm';

export class Stock1798700000000 implements MigrationInterface {
  async up(db:QueryRunner) {
    await db.query(`CREATE TABLE stock_items (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      org uuid NOT NULL REFERENCES organizations(id),
      sku varchar(48) NOT NULL, name varchar(120) NOT NULL,
      unit text NOT NULL CHECK (unit IN ('pcs','kg','m','l')),
      minimum integer NOT NULL CHECK (minimum>=0),
      balance integer NOT NULL DEFAULT 0 CHECK (balance>=0),
      revision integer NOT NULL DEFAULT 0,
      UNIQUE(org,sku),
      CHECK (unit!='pcs' OR (balance%1000=0 AND minimum%1000=0)))`);
    await db.query(`CREATE TABLE stock_moves (
      item uuid NOT NULL REFERENCES stock_items(id),
      revision integer NOT NULL,
      actor uuid NOT NULL REFERENCES masters(id),
      "orderId" uuid REFERENCES work_orders(id),
      kind text NOT NULL CHECK (kind IN ('receive','loss','issue','return')),
      delta integer NOT NULL CHECK (delta<>0),
      note varchar(200) NOT NULL,
      "createdAt" timestamptz NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY(item,revision),
      CHECK ((kind IN ('issue','return'))=("orderId" IS NOT NULL)),
      CHECK ((kind IN ('receive','return'))=(delta>0)))`);
    await db.query('CREATE INDEX stock_order ON stock_moves ("orderId",item)');
    await db.query('CREATE INDEX stock_time ON stock_moves ("createdAt" DESC)');
  }
  async down(db:QueryRunner) {
    await db.query('DROP TABLE stock_moves, stock_items');
  }
}
