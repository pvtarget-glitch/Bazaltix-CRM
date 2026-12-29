import { MigrationInterface, QueryRunner } from "typeorm";

export class Initial1798500000000 implements MigrationInterface {
    name = 'Initial1798500000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "services" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying NOT NULL, "description" character varying, "durationMinutes" integer NOT NULL, "price" numeric(10,2) NOT NULL, "color" character varying, "isActive" boolean NOT NULL DEFAULT true, "previousPrice" numeric(10,2), "priceChangedAt" TIMESTAMP, "masterId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_ba2d347a3168a296416c6c5ccb2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "schedule_templates" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "dayOfWeek" integer NOT NULL, "startTime" character varying NOT NULL, "endTime" character varying NOT NULL, "slotDurationMinutes" integer NOT NULL DEFAULT '60', "isActive" boolean NOT NULL DEFAULT true, "masterId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_e29cc34d3450b4781c1aa72d8f8" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "masters" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "organizationId" uuid NOT NULL, "role" character varying NOT NULL DEFAULT 'staff', "name" character varying NOT NULL, "email" character varying NOT NULL, "passwordHash" character varying NOT NULL, "phone" character varying, "description" character varying, "avatarUrl" character varying, "telegramBotToken" character varying, "telegramChatId" character varying, "telegramBotUsername" character varying, "isActive" boolean NOT NULL DEFAULT true, "botIsRunning" boolean NOT NULL DEFAULT false, "scheduleHorizonDays" integer NOT NULL DEFAULT '30', "language" character varying NOT NULL DEFAULT 'ru', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_1bafd4198135db9f28c6451eafe" UNIQUE ("email"), CONSTRAINT "UQ_5d1c516587d397900fc49032dfb" UNIQUE ("telegramBotToken"), CONSTRAINT "PK_ffb63641dda57195f6e23dc4c0d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."slots_status_enum" AS ENUM('free', 'booked', 'blocked')`);
        await queryRunner.query(`CREATE TABLE "slots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL, "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL, "status" "public"."slots_status_enum" NOT NULL DEFAULT 'free', "serviceId" uuid, "masterId" uuid NOT NULL, "note" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_8b553bb1941663b63fd38405e42" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."bookings_status_enum" AS ENUM('pending', 'confirmed', 'cancelled_by_client', 'cancelled_by_master', 'completed', 'no_show')`);
        await queryRunner.query(`CREATE TABLE "bookings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "status" "public"."bookings_status_enum" NOT NULL DEFAULT 'pending', "clientId" uuid NOT NULL, "slotId" uuid NOT NULL, "clientNote" character varying, "masterNote" character varying, "reminderJobId" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "REL_bb2c09a19d48380aca836adf7d" UNIQUE ("slotId"), CONSTRAINT "PK_bee6805982cc1e248e94ce94957" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "clients" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "organizationId" uuid NOT NULL, "telegramId" character varying, "firstName" character varying NOT NULL, "lastName" character varying, "username" character varying, "phone" character varying, "notes" character varying, "language" character varying NOT NULL DEFAULT 'ru', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_092290e1ab6167668730e6ebadd" UNIQUE ("organizationId", "telegramId"), CONSTRAINT "PK_f1ab7cf3a5714dbc6bb4e1c28a4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "organizations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying NOT NULL, CONSTRAINT "PK_6b031fcd0863e3f6b44230163f9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."work_orders_stage_enum" AS ENUM('new', 'active', 'done', 'cancelled')`);
        await queryRunner.query(`CREATE TABLE "work_orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "organizationId" uuid NOT NULL, "title" character varying NOT NULL, "stage" "public"."work_orders_stage_enum" NOT NULL DEFAULT 'new', "clientId" uuid NOT NULL, "assigneeId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_29f6c1884082ee6f535aed93660" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b1cbca84698831b2dd9553ec80" ON "work_orders" ("organizationId", "createdAt") `);
        await queryRunner.query(`ALTER TABLE "services" ADD CONSTRAINT "FK_34630cf0144b2f72cc7ae6fe153" FOREIGN KEY ("masterId") REFERENCES "masters"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "schedule_templates" ADD CONSTRAINT "FK_6d448b6e9f20400955990876967" FOREIGN KEY ("masterId") REFERENCES "masters"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "masters" ADD CONSTRAINT "FK_3b93f59198d420266dcb9999721" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "slots" ADD CONSTRAINT "FK_5ed53e8329d06c7e7e9ec300816" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "slots" ADD CONSTRAINT "FK_c340bbff6d8c04c1d6f38268194" FOREIGN KEY ("masterId") REFERENCES "masters"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bookings" ADD CONSTRAINT "FK_ea203405627b9fb15023dd75661" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bookings" ADD CONSTRAINT "FK_bb2c09a19d48380aca836adf7d9" FOREIGN KEY ("slotId") REFERENCES "slots"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "work_orders" ADD CONSTRAINT "FK_eff050070ed4e6e4ec5f9a33ed1" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "work_orders" ADD CONSTRAINT "FK_5236c24f698a6ab3db9b7f1500f" FOREIGN KEY ("assigneeId") REFERENCES "masters"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "work_orders" DROP CONSTRAINT "FK_5236c24f698a6ab3db9b7f1500f"`);
        await queryRunner.query(`ALTER TABLE "work_orders" DROP CONSTRAINT "FK_eff050070ed4e6e4ec5f9a33ed1"`);
        await queryRunner.query(`ALTER TABLE "bookings" DROP CONSTRAINT "FK_bb2c09a19d48380aca836adf7d9"`);
        await queryRunner.query(`ALTER TABLE "bookings" DROP CONSTRAINT "FK_ea203405627b9fb15023dd75661"`);
        await queryRunner.query(`ALTER TABLE "slots" DROP CONSTRAINT "FK_c340bbff6d8c04c1d6f38268194"`);
        await queryRunner.query(`ALTER TABLE "slots" DROP CONSTRAINT "FK_5ed53e8329d06c7e7e9ec300816"`);
        await queryRunner.query(`ALTER TABLE "masters" DROP CONSTRAINT "FK_3b93f59198d420266dcb9999721"`);
        await queryRunner.query(`ALTER TABLE "schedule_templates" DROP CONSTRAINT "FK_6d448b6e9f20400955990876967"`);
        await queryRunner.query(`ALTER TABLE "services" DROP CONSTRAINT "FK_34630cf0144b2f72cc7ae6fe153"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b1cbca84698831b2dd9553ec80"`);
        await queryRunner.query(`DROP TABLE "work_orders"`);
        await queryRunner.query(`DROP TYPE "public"."work_orders_stage_enum"`);
        await queryRunner.query(`DROP TABLE "organizations"`);
        await queryRunner.query(`DROP TABLE "clients"`);
        await queryRunner.query(`DROP TABLE "bookings"`);
        await queryRunner.query(`DROP TYPE "public"."bookings_status_enum"`);
        await queryRunner.query(`DROP TABLE "slots"`);
        await queryRunner.query(`DROP TYPE "public"."slots_status_enum"`);
        await queryRunner.query(`DROP TABLE "masters"`);
        await queryRunner.query(`DROP TABLE "schedule_templates"`);
        await queryRunner.query(`DROP TABLE "services"`);
    }

}
