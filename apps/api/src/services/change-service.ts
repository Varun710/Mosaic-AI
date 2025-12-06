import { db, changes, changeSets, projects } from '../db/drizzle.js';
import { eq, and, desc } from 'drizzle-orm';
import { randomUUID } from 'crypto';

interface CreateChangeParams {
  projectId: string;
  elementId?: string;
  type: 'STYLE_CHANGE' | 'LAYOUT_CHANGE' | 'MOVE_CHANGE' | 'TEXT_CHANGE';
  filePath: string;
  patch: string;
  changeSetId?: string;
}

interface CreateChangeSetParams {
  projectId: string;
  userId: string;
  title?: string;
  description?: string;
}

class ChangeService {
  /**
   * Create a new change and optionally associate it with a change set
   */
  async createChange(params: CreateChangeParams) {
    const changeId = randomUUID();
    
    await db.insert(changes).values({
      id: changeId,
      projectId: params.projectId,
      changeSetId: params.changeSetId,
      elementId: params.elementId,
      type: params.type,
      filePath: params.filePath,
      patch: params.patch,
      status: 'STAGED',
    });

    return changeId;
  }

  /**
   * Create a new change set
   */
  async createChangeSet(params: CreateChangeSetParams) {
    const changeSetId = randomUUID();

    await db.insert(changeSets).values({
      id: changeSetId,
      projectId: params.projectId,
      userId: params.userId,
      title: params.title || 'Untitled Changes',
      description: params.description,
      status: 'DRAFT',
    });

    return changeSetId;
  }

  /**
   * Get all changes for a project
   */
  async getChanges(projectId: string, changeSetId?: string) {
    const query = db
      .select()
      .from(changes)
      .where(eq(changes.projectId, projectId))
      .orderBy(desc(changes.createdAt));

    if (changeSetId) {
      query.where(and(eq(changes.projectId, projectId), eq(changes.changeSetId, changeSetId)));
    }

    return query;
  }

  /**
   * Get all change sets for a project
   */
  async getChangeSets(projectId: string) {
    return db
      .select()
      .from(changeSets)
      .where(eq(changeSets.projectId, projectId))
      .orderBy(desc(changeSets.createdAt));
  }

  /**
   * Get a specific change set with its changes
   */
  async getChangeSet(changeSetId: string) {
    const [changeSet] = await db
      .select()
      .from(changeSets)
      .where(eq(changeSets.id, changeSetId))
      .limit(1);

    if (!changeSet) {
      return null;
    }

    const changeSetChanges = await db
      .select()
      .from(changes)
      .where(eq(changes.changeSetId, changeSetId));

    return {
      ...changeSet,
      changes: changeSetChanges,
    };
  }

  /**
   * Update change set status
   */
  async updateChangeSetStatus(changeSetId: string, status: 'DRAFT' | 'PUBLISHED' | 'MERGED' | 'CLOSED') {
    await db
      .update(changeSets)
      .set({ status, updatedAt: new Date() })
      .where(eq(changeSets.id, changeSetId));
  }

  /**
   * Update change set PR info
   */
  async updateChangeSetPR(changeSetId: string, prNumber: number, prUrl: string) {
    await db
      .update(changeSets)
      .set({
        prNumber,
        prUrl,
        status: 'PUBLISHED',
        updatedAt: new Date(),
      })
      .where(eq(changeSets.id, changeSetId));
  }

  /**
   * Discard a change
   */
  async discardChange(changeId: string) {
    await db
      .update(changes)
      .set({ status: 'DISCARDED', updatedAt: new Date() })
      .where(eq(changes.id, changeId));
  }

  /**
   * Get or create active change set for a project
   */
  async getOrCreateActiveChangeSet(projectId: string, userId: string) {
    // Find existing DRAFT change set
    const [existing] = await db
      .select()
      .from(changeSets)
      .where(and(eq(changeSets.projectId, projectId), eq(changeSets.status, 'DRAFT')))
      .orderBy(desc(changeSets.createdAt))
      .limit(1);

    if (existing) {
      return existing.id;
    }

    // Create new change set
    return this.createChangeSet({ projectId, userId });
  }
}

export const changeService = new ChangeService();

