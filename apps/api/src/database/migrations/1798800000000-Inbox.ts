import { MigrationInterface, QueryRunner } from 'typeorm';

export class Inbox1798800000000 implements MigrationInterface {
  async up(db:QueryRunner) {
    await db.query(`CREATE TABLE inbox_settings (
      recipient uuid PRIMARY KEY REFERENCES masters(id) ON DELETE CASCADE,
      minutes integer NOT NULL CHECK (minutes IN (0,15,30,60,120)),
      overdue boolean NOT NULL, stock boolean NOT NULL
    )`);
    await db.query(`CREATE TABLE inbox (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      recipient uuid NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
      kind text NOT NULL CHECK(kind IN ('assigned','released','changed','cancelled','soon','late','low')),
      "orderId" uuid REFERENCES work_orders(id) ON DELETE CASCADE,
      item uuid REFERENCES stock_items(id) ON DELETE CASCADE,
      "createdAt" timestamptz NOT NULL DEFAULT clock_timestamp(),
      seen boolean NOT NULL DEFAULT false,
      CHECK (("orderId" IS NULL) = (kind='low') AND (item IS NOT NULL) = (kind='low')),
      UNIQUE(recipient,"orderId",kind), UNIQUE(recipient,item)
    )`);
    await db.query('CREATE INDEX inbox_feed ON inbox(recipient,seen,"createdAt" DESC)');
    await db.query('CREATE INDEX inbox_order ON inbox("orderId")');
    await db.query('CREATE INDEX inbox_item ON inbox(item)');
    await db.query(`CREATE INDEX inbox_times ON work_orders("startsAt","endsAt")
      WHERE stage IN ('new','active') AND "startsAt" IS NOT NULL`);

    // Keep only the relevant assignment and reminders, even for Telegram cancellations.
    await db.query(`CREATE FUNCTION sync_order_inbox() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE event_kind text;
      BEGIN
        IF TG_OP='INSERT' THEN
          event_kind:='assigned';
        ELSE
          IF OLD."assigneeId"=NEW."assigneeId" AND OLD."startsAt" IS NOT DISTINCT FROM NEW."startsAt"
            AND OLD."endsAt" IS NOT DISTINCT FROM NEW."endsAt"
            AND (OLD.stage=NEW.stage OR (OLD.stage IN ('new','active') AND NEW.stage IN ('new','active')))
          THEN RETURN NEW; END IF;
          DELETE FROM inbox WHERE "orderId"=NEW.id;
          IF OLD."assigneeId"<>NEW."assigneeId" THEN
            INSERT INTO inbox(recipient,kind,"orderId") VALUES(OLD."assigneeId",'released',NEW.id);
            event_kind:='assigned';
          ELSE
            event_kind:='changed';
          END IF;
        END IF;
        IF NEW.stage='done' THEN RETURN NEW; END IF;
        IF NEW.stage='cancelled' THEN event_kind:='cancelled'; END IF;
        INSERT INTO inbox(recipient,kind,"orderId") VALUES(NEW."assigneeId",event_kind,NEW.id);
        RETURN NEW;
      END $$`);
    await db.query(`CREATE TRIGGER order_inbox AFTER INSERT OR UPDATE ON work_orders
      FOR EACH ROW EXECUTE FUNCTION sync_order_inbox()`);

    await db.query(`CREATE FUNCTION sync_stock_inbox() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.balance>NEW.minimum THEN
          DELETE FROM inbox WHERE item=NEW.id;
        ELSE
          INSERT INTO inbox(recipient,kind,item)
            SELECT m.id,'low',NEW.id FROM masters m LEFT JOIN inbox_settings p ON p.recipient=m.id
            WHERE m."organizationId"=NEW.org AND m.role='owner' AND m."isActive" AND coalesce(p.stock,true)
            ON CONFLICT DO NOTHING;
        END IF;
        RETURN NEW;
      END $$`);
    await db.query(`CREATE TRIGGER stock_inbox AFTER INSERT OR UPDATE ON stock_items
      FOR EACH ROW EXECUTE FUNCTION sync_stock_inbox()`);
    await db.query(`INSERT INTO inbox(recipient,kind,item)
      SELECT m.id,'low',i.id FROM stock_items i JOIN masters m ON m."organizationId"=i.org
      WHERE m.role='owner' AND m."isActive" AND i.balance<=i.minimum`);
  }
  async down(db:QueryRunner){
    await db.query('DROP TRIGGER stock_inbox ON stock_items');
    await db.query('DROP TRIGGER order_inbox ON work_orders');
    await db.query('DROP FUNCTION sync_stock_inbox(), sync_order_inbox()');
    await db.query('DROP INDEX inbox_times');
    await db.query('DROP TABLE inbox, inbox_settings');
  }
}
