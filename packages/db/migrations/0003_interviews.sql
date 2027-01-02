CREATE TABLE "interview_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"org_id" text NOT NULL,
	"interview_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"topic" text NOT NULL,
	"text" text NOT NULL,
	"look_for" jsonb NOT NULL,
	"evaluation" jsonb
);
--> statement-breakpoint
CREATE TABLE "interview_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"org_id" text NOT NULL,
	"interview_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"question_index" integer NOT NULL,
	"speaker" text NOT NULL,
	"text" text NOT NULL,
	"skipped" boolean DEFAULT false NOT NULL,
	"submission_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"org_id" text NOT NULL,
	"role_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"question_index" integer DEFAULT 0 NOT NULL,
	"follow_ups" integer DEFAULT 0 NOT NULL,
	"reservation_id" uuid NOT NULL,
	"simulated" boolean NOT NULL,
	"overall" integer,
	"narrative" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"scoring_started_at" timestamp with time zone,
	CONSTRAINT "interviews_done_chk" CHECK (("interviews"."status" = 'done') = ("interviews"."narrative" is not null))
);
--> statement-breakpoint
ALTER TABLE "interview_questions" ADD CONSTRAINT "interview_questions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_questions" ADD CONSTRAINT "interview_questions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_questions" ADD CONSTRAINT "interview_questions_interview_id_interviews_id_fk" FOREIGN KEY ("interview_id") REFERENCES "public"."interviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_turns" ADD CONSTRAINT "interview_turns_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_turns" ADD CONSTRAINT "interview_turns_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_turns" ADD CONSTRAINT "interview_turns_interview_id_interviews_id_fk" FOREIGN KEY ("interview_id") REFERENCES "public"."interviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_role_id_target_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."target_roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "interview_questions_position_idx" ON "interview_questions" USING btree ("interview_id","position");--> statement-breakpoint
CREATE INDEX "interview_questions_user_idx" ON "interview_questions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "interview_turns_position_idx" ON "interview_turns" USING btree ("interview_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "interview_turns_submission_idx" ON "interview_turns" USING btree ("interview_id","submission_id");--> statement-breakpoint
CREATE INDEX "interview_turns_user_idx" ON "interview_turns" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "interviews_user_created_idx" ON "interviews" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "interviews_role_idx" ON "interviews" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "interviews_one_active_idx" ON "interviews" USING btree ("user_id") WHERE "interviews"."status" = 'active';--> statement-breakpoint
CREATE INDEX "interviews_scoring_idx" ON "interviews" USING btree ("scoring_started_at") WHERE "interviews"."status" = 'scoring';