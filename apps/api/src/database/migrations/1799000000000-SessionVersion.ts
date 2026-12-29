import { MigrationInterface, QueryRunner } from 'typeorm';

export class SessionVersion1799000000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query('ALTER TABLE masters ADD "sessionVersion" integer NOT NULL DEFAULT 0');
  }

  async down(db: QueryRunner) {
    await db.query('ALTER TABLE masters DROP COLUMN "sessionVersion"');
  }
}
