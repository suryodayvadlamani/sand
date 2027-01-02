CREATE TABLE "tailored_resumes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"org_id" text NOT NULL,
	"role_id" uuid NOT NULL,
	"based_on" text NOT NULL,
	"text" text NOT NULL,
	"summary" text NOT NULL,
	"changes" jsonb NOT NULL,
	"gaps" jsonb NOT NULL,
	"checks" jsonb NOT NULL,
	"simulated" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tailored_resumes" ADD CONSTRAINT "tailored_resumes_role_id_target_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."target_roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tailored_resumes_user_created_idx" ON "tailored_resumes" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "tailored_resumes_role_idx" ON "tailored_resumes" USING btree ("role_id");