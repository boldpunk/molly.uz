-- Kitchen constructor tables (kc_*). Additive and idempotent: safe to run
-- on every deploy. Generated from src/db/schema.ts with drizzle-kit export;
-- regenerate when a kc_ table changes. Touches no other table.
CREATE TABLE IF NOT EXISTS "kc_appliance_models" (
	"code" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"depth" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"action" text NOT NULL,
	"actor" text,
	"diff" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_estimates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_id" uuid NOT NULL,
	"price_version_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"total" bigint NOT NULL,
	"complete" boolean NOT NULL,
	"preliminary" boolean NOT NULL,
	"snapshot" jsonb NOT NULL,
	"rules_snapshot" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_handle_types" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"image_id" uuid,
	"active" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_hardware_brands" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"logo_id" uuid,
	"active" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_hardware_items" (
	"code" text PRIMARY KEY NOT NULL,
	"brand" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"customer_supplied" boolean DEFAULT false NOT NULL,
	"dimensions" jsonb,
	"active" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"request_id" uuid,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"contact_method" text NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"consent_at" timestamp NOT NULL,
	"consent_version" text NOT NULL,
	"cta" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_materials" (
	"code" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"hex" text NOT NULL,
	"image_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"kind" text NOT NULL,
	"alt" text DEFAULT '' NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_module_types" (
	"code" text PRIMARY KEY NOT NULL,
	"module_group" text NOT NULL,
	"role" text DEFAULT 'plain' NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"image_id" uuid,
	"width_rule" jsonb NOT NULL,
	"default_width" integer,
	"height" integer,
	"depth" integer NOT NULL,
	"niche" jsonb,
	"compatible_hardware" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_price_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"published_at" timestamp,
	"published_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_pricing_rules" (
	"version_id" uuid NOT NULL,
	"key" text NOT NULL,
	"value" jsonb,
	"approved" boolean DEFAULT false NOT NULL,
	CONSTRAINT "kc_pricing_rules_version_id_key_unique" UNIQUE("version_id","key")
);

CREATE TABLE IF NOT EXISTS "kc_project_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"author_kind" text NOT NULL,
	"author_id" uuid,
	"reason" text DEFAULT '' NOT NULL,
	"config" jsonb NOT NULL,
	"issues" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "kc_project_revisions_project_id_number_unique" UNIQUE("project_id","number")
);

CREATE TABLE IF NOT EXISTS "kc_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text,
	"access_token" text NOT NULL,
	"customer_id" uuid,
	"status" text DEFAULT 'draft' NOT NULL,
	"client_revision_id" uuid,
	"current_revision_id" uuid,
	"request_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "kc_projects_number_unique" UNIQUE("number"),
	CONSTRAINT "kc_projects_access_token_unique" UNIQUE("access_token")
);

CREATE TABLE IF NOT EXISTS "kc_services" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"unit" text DEFAULT 'set' NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS "kc_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb,
	"approved" boolean DEFAULT false NOT NULL,
	"updated_by" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
  ALTER TABLE "kc_estimates" ADD CONSTRAINT "kc_estimates_revision_id_kc_project_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."kc_project_revisions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_estimates" ADD CONSTRAINT "kc_estimates_price_version_id_kc_price_versions_id_fk" FOREIGN KEY ("price_version_id") REFERENCES "public"."kc_price_versions"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_handle_types" ADD CONSTRAINT "kc_handle_types_image_id_kc_media_assets_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."kc_media_assets"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_hardware_brands" ADD CONSTRAINT "kc_hardware_brands_logo_id_kc_media_assets_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."kc_media_assets"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_leads" ADD CONSTRAINT "kc_leads_project_id_kc_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."kc_projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_leads" ADD CONSTRAINT "kc_leads_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_materials" ADD CONSTRAINT "kc_materials_image_id_kc_media_assets_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."kc_media_assets"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_module_types" ADD CONSTRAINT "kc_module_types_image_id_kc_media_assets_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."kc_media_assets"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_pricing_rules" ADD CONSTRAINT "kc_pricing_rules_version_id_kc_price_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."kc_price_versions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_project_revisions" ADD CONSTRAINT "kc_project_revisions_project_id_kc_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."kc_projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_project_revisions" ADD CONSTRAINT "kc_project_revisions_author_id_admin_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_projects" ADD CONSTRAINT "kc_projects_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kc_projects" ADD CONSTRAINT "kc_projects_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "kc_audit_log_entity_idx" ON "kc_audit_log" USING btree ("entity","entity_id","created_at");

CREATE INDEX IF NOT EXISTS "kc_estimates_revision_idx" ON "kc_estimates" USING btree ("revision_id");

CREATE INDEX IF NOT EXISTS "kc_projects_status_idx" ON "kc_projects" USING btree ("status","updated_at");
