import { MigrationInterface, QueryRunner } from 'typeorm';

export class Cms1798900000000 implements MigrationInterface {
  async up(db:QueryRunner) {
    await db.query(`CREATE TABLE cms_links (
      org uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
      assignee uuid NOT NULL REFERENCES masters(id),
      digest text NOT NULL UNIQUE,
      since bigint NOT NULL DEFAULT floor(extract(epoch from now())),
      "lastCheck" timestamptz)`);
    await db.query('ALTER TABLE work_orders ADD "cmsRequestId" varchar(16)');
    await db.query(`CREATE UNIQUE INDEX cms_request ON work_orders ("organizationId","cmsRequestId")
      WHERE "cmsRequestId" IS NOT NULL`);
  }
  async down(db:QueryRunner){
    await db.query('ALTER TABLE work_orders DROP "cmsRequestId"');
    await db.query('DROP TABLE cms_links');
  }
}
