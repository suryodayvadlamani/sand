CREATE TABLE "coaching_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"org_id" text NOT NULL,
	"session_id" uuid NOT NULL,
	"question_index" integer NOT NULL,
	"text" text NOT NULL,
	"evaluation" jsonb NOT NULL,
	"submission_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coaching_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"org_id" text NOT NULL,
	"session_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"topic" text NOT NULL,
	"text" text NOT NULL,
	"look_for" jsonb NOT NULL,
	"hint" text NOT NULL,
	"hint_shown" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coaching_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"org_id" text NOT NULL,
	"role_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"topic" text,
	"status" text DEFAULT 'active' NOT NULL,
	"question_index" integer DEFAULT 0 NOT NULL,
	"simulated" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "coaching_sessions_done_chk" CHECK (("coaching_sessions"."status" = 'done') = ("coaching_sessions"."ended_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "coaching_answers" ADD CONSTRAINT "coaching_answers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coaching_answers" ADD CONSTRAINT "coaching_answers_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coaching_answers" ADD CONSTRAINT "coaching_answers_session_id_coaching_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."coaching_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coaching_questions" ADD CONSTRAINT "coaching_questions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coaching_questions" ADD CONSTRAINT "coaching_questions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coaching_questions" ADD CONSTRAINT "coaching_questions_session_id_coaching_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."coaching_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coaching_sessions" ADD CONSTRAINT "coaching_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coaching_sessions" ADD CONSTRAINT "coaching_sessions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coaching_sessions" ADD CONSTRAINT "coaching_sessions_role_id_target_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."target_roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "coaching_answers_submission_idx" ON "coaching_answers" USING btree ("session_id","submission_id");--> statement-breakpoint
CREATE INDEX "coaching_answers_user_idx" ON "coaching_answers" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "coaching_questions_position_idx" ON "coaching_questions" USING btree ("session_id","position");--> statement-breakpoint
CREATE INDEX "coaching_questions_user_idx" ON "coaching_questions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "coaching_sessions_user_created_idx" ON "coaching_sessions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "coaching_sessions_role_idx" ON "coaching_sessions" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "coaching_sessions_one_active_idx" ON "coaching_sessions" USING btree ("user_id") WHERE "coaching_sessions"."status" = 'active';