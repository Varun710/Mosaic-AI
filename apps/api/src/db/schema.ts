import {
  pgTable,
  text,
  timestamp,
  integer,
  jsonb,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { randomUUID } from 'crypto';

// Enums
export const projectStatusEnum = pgEnum('project_status', [
  'IDLE',
  'CLONING',
  'READY',
  'DEV_SERVER_RUNNING',
  'ERROR',
]);

export const taskTypeEnum = pgEnum('task_type', [
  'STYLE_EDIT',
  'LAYOUT_EDIT',
  'MOVE_ELEMENT',
  'EXPLAIN',
  'COMMIT',
  'CREATE_PR',
]);

export const taskStatusEnum = pgEnum('task_status', [
  'PENDING',
  'IN_PROGRESS',
  'COMPLETED',
  'FAILED',
]);

export const changeTypeEnum = pgEnum('change_type', [
  'STYLE_CHANGE',
  'LAYOUT_CHANGE',
  'MOVE_CHANGE',
  'TEXT_CHANGE',
]);

export const changeStatusEnum = pgEnum('change_status', [
  'STAGED',
  'APPLIED',
  'DISCARDED',
]);

export const changeSetStatusEnum = pgEnum('change_set_status', [
  'DRAFT',
  'PUBLISHED',
  'MERGED',
  'CLOSED',
]);

export const devServerStatusEnum = pgEnum('dev_server_status', [
  'STARTING',
  'RUNNING',
  'STOPPED',
  'ERROR',
]);

// Users table
export const users = pgTable('users', {
  id: text('id').primaryKey(),
  githubId: text('github_id').notNull().unique(),
  username: text('username').notNull(),
  email: text('email'),
  avatarUrl: text('avatar_url'),
  githubToken: text('github_token'), // Encrypted GitHub OAuth token
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Projects table
export const projects = pgTable('projects', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  repoUrl: text('repo_url').notNull(),
  repoBranch: text('repo_branch').notNull().default('main'),
  repoPath: text('repo_path').notNull().default('.'),
  devCommand: text('dev_command').notNull().default('npm run dev'),
  devPort: integer('dev_port').notNull().default(3000),
  allowedPaths: text('allowed_paths').array().default([]).notNull(),
  status: projectStatusEnum('status').notNull().default('IDLE'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Tasks table
export const tasks = pgTable('tasks', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: taskTypeEnum('type').notNull(),
  status: taskStatusEnum('status').notNull().default('PENDING'),
  input: jsonb('input'),
  output: jsonb('output'),
  error: text('error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

// Routes table
export const routes = pgTable('routes', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  path: text('path').notNull(), // e.g., '/dashboard', '/settings'
  name: text('name').notNull(), // Human-readable name
  entryComponent: text('entry_component'), // File path to entry component
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Elements table
export const elements = pgTable('elements', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  elementId: text('element_id').notNull().unique(), // Unique identifier like 'mosaic_abc123'
  filePath: text('file_path').notNull(),
  astNodePath: jsonb('ast_node_path'), // Path to AST node (array of indices/keys)
  componentName: text('component_name'),
  parentElementId: text('parent_element_id').references(() => elements.elementId, { onDelete: 'set null' }),
  index: integer('index'), // Position within parent
  route: text('route'), // Associated route path
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ChangeSets table
export const changeSets = pgTable('change_sets', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title'),
  description: text('description'),
  branchName: text('branch_name'),
  prNumber: integer('pr_number'),
  prUrl: text('pr_url'),
  status: changeSetStatusEnum('status').notNull().default('DRAFT'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Changes table
export const changes = pgTable('changes', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  changeSetId: text('change_set_id').references(() => changeSets.id, { onDelete: 'set null' }),
  elementId: text('element_id').references(() => elements.elementId, { onDelete: 'set null' }),
  type: changeTypeEnum('type').notNull(),
  filePath: text('file_path').notNull(),
  patch: text('patch').notNull(), // Unified diff
  status: changeStatusEnum('status').notNull().default('STAGED'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// DevServerSessions table
export const devServerSessions = pgTable('dev_server_sessions', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }).unique(),
  port: integer('port'),
  pid: integer('pid'),
  status: devServerStatusEnum('status').notNull().default('STOPPED'),
  logs: text('logs').array().default([]).notNull(),
  startedAt: timestamp('started_at'),
  stoppedAt: timestamp('stopped_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  projects: many(projects),
  tasks: many(tasks),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, {
    fields: [projects.userId],
    references: [users.id],
  }),
  tasks: many(tasks),
  routes: many(routes),
  elements: many(elements),
  changeSets: many(changeSets),
  changes: many(changes),
  devServerSession: one(devServerSessions, {
    fields: [projects.id],
    references: [devServerSessions.projectId],
  }),
}));

export const tasksRelations = relations(tasks, ({ one }) => ({
  project: one(projects, {
    fields: [tasks.projectId],
    references: [projects.id],
  }),
  user: one(users, {
    fields: [tasks.userId],
    references: [users.id],
  }),
}));

export const routesRelations = relations(routes, ({ one }) => ({
  project: one(projects, {
    fields: [routes.projectId],
    references: [projects.id],
  }),
}));

export const elementsRelations = relations(elements, ({ one, many }) => ({
  project: one(projects, {
    fields: [elements.projectId],
    references: [projects.id],
  }),
  parent: one(elements, {
    fields: [elements.parentElementId],
    references: [elements.elementId],
    relationName: 'parent',
  }),
  children: many(elements, {
    relationName: 'parent',
  }),
}));

export const changeSetsRelations = relations(changeSets, ({ one, many }) => ({
  project: one(projects, {
    fields: [changeSets.projectId],
    references: [projects.id],
  }),
  user: one(users, {
    fields: [changeSets.userId],
    references: [users.id],
  }),
  changes: many(changes),
}));

export const changesRelations = relations(changes, ({ one }) => ({
  project: one(projects, {
    fields: [changes.projectId],
    references: [projects.id],
  }),
  changeSet: one(changeSets, {
    fields: [changes.changeSetId],
    references: [changeSets.id],
  }),
  element: one(elements, {
    fields: [changes.elementId],
    references: [elements.elementId],
  }),
}));

export const devServerSessionsRelations = relations(devServerSessions, ({ one }) => ({
  project: one(projects, {
    fields: [devServerSessions.projectId],
    references: [projects.id],
  }),
}));

