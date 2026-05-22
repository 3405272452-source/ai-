CREATE TABLE "wanjiedaoyou_simulations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(200) NOT NULL,
	"mode" varchar(20) NOT NULL,
	"world_template" jsonb NOT NULL,
	"current_world_time" varchar(100) DEFAULT '元年一月' NOT NULL,
	"current_round" integer DEFAULT 0 NOT NULL,
	"world_chronicle" text DEFAULT '' NOT NULL,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wanjiedaoyou_character_memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"memory_type" varchar(20) NOT NULL,
	"level" integer DEFAULT 0 NOT NULL,
	"title" varchar(300) NOT NULL,
	"content" text NOT NULL,
	"content_length" integer NOT NULL,
	"importance" double precision DEFAULT 0.5 NOT NULL,
	"emotional_intensity" double precision DEFAULT 0,
	"recall_count" integer DEFAULT 0 NOT NULL,
	"clarity" double precision DEFAULT 1.0 NOT NULL,
	"confidence" double precision DEFAULT 1.0 NOT NULL,
	"secrecy" integer DEFAULT 0 NOT NULL,
	"world_time" varchar(100),
	"last_recalled_at" timestamp,
	"last_recalled_world_time" varchar(100),
	"source_event_id" uuid,
	"related_character_ids" jsonb DEFAULT '[]'::jsonb,
	"related_location_ids" jsonb DEFAULT '[]'::jsonb,
	"tags" jsonb DEFAULT '[]'::jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wanjiedaoyou_world_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"simulation_id" uuid NOT NULL,
	"event_type" varchar(50) NOT NULL,
	"world_time" varchar(100) NOT NULL,
	"location_id" varchar(100),
	"objective_facts" jsonb NOT NULL,
	"public_summary" text NOT NULL,
	"private_summary" text,
	"participants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"state_changes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"memory_write_plan" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"caused_by_event_id" uuid,
	"probability" double precision,
	"roll" double precision,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wanjiedaoyou_character_knowledge" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"fact_id" varchar(200) NOT NULL,
	"fact_content" text NOT NULL,
	"source" varchar(50) NOT NULL,
	"confidence" double precision DEFAULT 0.8 NOT NULL,
	"is_false_belief" boolean DEFAULT false NOT NULL,
	"secrecy" integer DEFAULT 0 NOT NULL,
	"learned_at_world_time" varchar(100),
	"source_event_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wanjiedaoyou_character_relations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from_character_id" uuid NOT NULL,
	"to_character_id" uuid NOT NULL,
	"trust" integer DEFAULT 50 NOT NULL,
	"favorability" integer DEFAULT 50 NOT NULL,
	"fear" integer DEFAULT 0 NOT NULL,
	"grudge" integer DEFAULT 0 NOT NULL,
	"jealousy" integer DEFAULT 0 NOT NULL,
	"debt" integer DEFAULT 0 NOT NULL,
	"relation_label" varchar(50),
	"last_interaction_summary" text,
	"secret_leverage" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wanjiedaoyou_character_memories" ADD CONSTRAINT "wanjiedaoyou_character_memories_character_id_wanjiedaoyou_cultivators_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."wanjiedaoyou_cultivators"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wanjiedaoyou_world_events" ADD CONSTRAINT "wanjiedaoyou_world_events_simulation_id_wanjiedaoyou_simulations_id_fk" FOREIGN KEY ("simulation_id") REFERENCES "public"."wanjiedaoyou_simulations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wanjiedaoyou_character_knowledge" ADD CONSTRAINT "wanjiedaoyou_character_knowledge_character_id_wanjiedaoyou_cultivators_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."wanjiedaoyou_cultivators"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wanjiedaoyou_character_relations" ADD CONSTRAINT "wanjiedaoyou_character_relations_from_character_id_wanjiedaoyou_cultivators_id_fk" FOREIGN KEY ("from_character_id") REFERENCES "public"."wanjiedaoyou_cultivators"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wanjiedaoyou_character_relations" ADD CONSTRAINT "wanjiedaoyou_character_relations_to_character_id_wanjiedaoyou_cultivators_id_fk" FOREIGN KEY ("to_character_id") REFERENCES "public"."wanjiedaoyou_cultivators"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "simulations_user_status_idx" ON "wanjiedaoyou_simulations" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "memories_character_type_level_idx" ON "wanjiedaoyou_character_memories" USING btree ("character_id","memory_type","level");--> statement-breakpoint
CREATE INDEX "memories_character_importance_idx" ON "wanjiedaoyou_character_memories" USING btree ("character_id","importance");--> statement-breakpoint
CREATE INDEX "memories_character_recall_idx" ON "wanjiedaoyou_character_memories" USING btree ("character_id","recall_count");--> statement-breakpoint
CREATE INDEX "memories_source_event_idx" ON "wanjiedaoyou_character_memories" USING btree ("source_event_id");--> statement-breakpoint
CREATE INDEX "world_events_simulation_time_idx" ON "wanjiedaoyou_world_events" USING btree ("simulation_id","world_time");--> statement-breakpoint
CREATE INDEX "world_events_simulation_type_idx" ON "wanjiedaoyou_world_events" USING btree ("simulation_id","event_type");--> statement-breakpoint
CREATE INDEX "knowledge_character_fact_idx" ON "wanjiedaoyou_character_knowledge" USING btree ("character_id","fact_id");--> statement-breakpoint
CREATE INDEX "knowledge_character_source_idx" ON "wanjiedaoyou_character_knowledge" USING btree ("character_id","source");--> statement-breakpoint
CREATE INDEX "relations_from_to_idx" ON "wanjiedaoyou_character_relations" USING btree ("from_character_id","to_character_id");--> statement-breakpoint
CREATE INDEX "relations_to_idx" ON "wanjiedaoyou_character_relations" USING btree ("to_character_id");
