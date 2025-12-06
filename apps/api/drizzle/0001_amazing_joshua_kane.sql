CREATE TYPE "public"."change_set_status" AS ENUM('DRAFT', 'PUBLISHED', 'MERGED', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."change_status" AS ENUM('STAGED', 'APPLIED', 'DISCARDED');--> statement-breakpoint
CREATE TYPE "public"."change_type" AS ENUM('STYLE_CHANGE', 'LAYOUT_CHANGE', 'MOVE_CHANGE', 'TEXT_CHANGE');--> statement-breakpoint
CREATE TYPE "public"."dev_server_status" AS ENUM('STARTING', 'RUNNING', 'STOPPED', 'ERROR');--> statement-breakpoint
CREATE TABLE "change_sets" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"user_id" text NOT NULL,
	"title" text,
	"description" text,
	"branch_name" text,
	"pr_number" integer,
	"pr_url" text,
	"status" "change_set_status" DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "changes" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"change_set_id" text,
	"element_id" text,
	"type" "change_type" NOT NULL,
	"file_path" text NOT NULL,
	"patch" text NOT NULL,
	"status" "change_status" DEFAULT 'STAGED' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dev_server_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"port" integer,
	"pid" integer,
	"status" "dev_server_status" DEFAULT 'STOPPED' NOT NULL,
	"logs" text[] DEFAULT '{}' NOT NULL,
	"started_at" timestamp,
	"stopped_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "dev_server_sessions_project_id_unique" UNIQUE("project_id")
);
--> statement-breakpoint
CREATE TABLE "elements" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"element_id" text NOT NULL,
	"file_path" text NOT NULL,
	"ast_node_path" jsonb,
	"component_name" text,
	"parent_element_id" text,
	"index" integer,
	"route" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "elements_element_id_unique" UNIQUE("element_id")
);
--> statement-breakpoint
CREATE TABLE "routes" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"path" text NOT NULL,
	"name" text NOT NULL,
	"entry_component" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "change_sets" ADD CONSTRAINT "change_sets_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_sets" ADD CONSTRAINT "change_sets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "changes" ADD CONSTRAINT "changes_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "changes" ADD CONSTRAINT "changes_change_set_id_change_sets_id_fk" FOREIGN KEY ("change_set_id") REFERENCES "public"."change_sets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "changes" ADD CONSTRAINT "changes_element_id_elements_element_id_fk" FOREIGN KEY ("element_id") REFERENCES "public"."elements"("element_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dev_server_sessions" ADD CONSTRAINT "dev_server_sessions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elements" ADD CONSTRAINT "elements_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elements" ADD CONSTRAINT "elements_parent_element_id_elements_element_id_fk" FOREIGN KEY ("parent_element_id") REFERENCES "public"."elements"("element_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;