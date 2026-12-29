import { MigrationInterface, QueryRunner } from 'typeorm';

export class Calendar1798600000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`ALTER TABLE work_orders
      ADD "startsAt" timestamptz, ADD "endsAt" timestamptz,
      ADD "bookingId" uuid UNIQUE REFERENCES bookings(id) ON DELETE SET NULL,
      ADD CONSTRAINT order_window CHECK (
        ("startsAt" IS NULL AND "endsAt" IS NULL) OR
        ("startsAt" IS NOT NULL AND "endsAt" IS NOT NULL AND "startsAt" < "endsAt"))`);
    await db.query('CREATE INDEX work_calendar ON work_orders ("assigneeId","startsAt","endsAt")');
    await db.query('CREATE INDEX slot_calendar ON slots ("masterId","startsAt","endsAt")');
    await db.query(`INSERT INTO work_orders
      ("organizationId","assigneeId","clientId","bookingId","startsAt","endsAt",title,description,"createdAt")
      SELECT m."organizationId",m.id,b."clientId",b.id,s."startsAt",s."endsAt",
        left(coalesce(v.name,'Telegram'),150),left(coalesce(b."clientNote",''),4000),b."createdAt"
      FROM bookings b JOIN slots s ON s.id=b."slotId" JOIN masters m ON m.id=s."masterId"
      JOIN clients c ON c.id=b."clientId" AND c."organizationId"=m."organizationId"
      LEFT JOIN services v ON v.id=s."serviceId"
      WHERE b.status IN ('pending','confirmed') AND s."endsAt">s."startsAt"`);
  }

  async down(db: QueryRunner) {
    await db.query('DROP INDEX slot_calendar');
    await db.query('DROP INDEX work_calendar');
    await db.query('ALTER TABLE work_orders DROP "bookingId", DROP "startsAt", DROP "endsAt"');
  }
}
