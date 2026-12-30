import { MigrationInterface, QueryRunner } from 'typeorm';

export class Integrations1799100000000 implements MigrationInterface {
  async up(db:QueryRunner) {
    await db.query(`
      CREATE TABLE integration_keys (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        org uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
        name text NOT NULL, digest text UNIQUE NOT NULL, scopes text[] NOT NULL,
        used timestamptz, UNIQUE(org,name)
      );
      CREATE TABLE inbound_events (
        org uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
        source text NOT NULL, id uuid NOT NULL, fingerprint text NOT NULL,
        order_id uuid NOT NULL, received timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY(org,source,id)
      );
      CREATE TABLE webhook_targets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        org uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
        url text NOT NULL, secret text NOT NULL, paused boolean NOT NULL DEFAULT false,
        UNIQUE(org,url)
      );
      CREATE TABLE webhook_jobs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        target uuid NOT NULL REFERENCES webhook_targets ON DELETE CASCADE,
        kind text NOT NULL, order_id uuid NOT NULL, stage text NOT NULL,
        created timestamptz NOT NULL DEFAULT now(), due timestamptz DEFAULT now(),
        attempts int NOT NULL DEFAULT 0, result text NOT NULL DEFAULT 'queued'
      );
      CREATE INDEX jobs_due ON webhook_jobs(due) WHERE due IS NOT NULL;
      CREATE INDEX jobs_history ON webhook_jobs(target,created DESC);
      CREATE INDEX incoming_history ON inbound_events(org,received DESC);
      CREATE FUNCTION enqueue_crm_event() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP='UPDATE' AND NEW.stage=OLD.stage THEN RETURN NEW; END IF;
        INSERT INTO webhook_jobs(target,kind,order_id,stage)
          SELECT id, CASE WHEN TG_OP='INSERT' THEN 'crm.order.created.v1'
                         ELSE 'crm.order.stage.v1' END, NEW.id, NEW.stage
          FROM webhook_targets WHERE org=NEW."organizationId" AND NOT paused;
        RETURN NEW;
      END $$;
      CREATE TRIGGER crm_event AFTER INSERT OR UPDATE OF stage ON work_orders
        FOR EACH ROW EXECUTE FUNCTION enqueue_crm_event();
    `);
  }
  async down(db:QueryRunner) {
    await db.query(`DROP TRIGGER crm_event ON work_orders;
      DROP FUNCTION enqueue_crm_event();
      DROP TABLE webhook_jobs,webhook_targets,inbound_events,integration_keys`);
  }
}
