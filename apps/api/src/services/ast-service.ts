import { db, projects } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';
import { projectManager } from './project-manager.js';
import { ASTParser } from '@mosaic-ai/ast';
import { StyleTransformer, StyleChange } from '@mosaic-ai/ast';
import { LayoutTransformer, LayoutChange } from '@mosaic-ai/ast';
import { PatchGenerator } from '@mosaic-ai/ast';
import { DOMToCodeMapper } from '@mosaic-ai/ast';
import * as fs from 'fs/promises';
import * as path from 'path';

interface ElementContext {
  filePath: string;
  line: number;
  column: number;
  code: string;
  className?: string;
}

interface ApplyResult {
  success: boolean;
  patch?: string;
  filePath?: string;
  error?: string;
}

class ASTService {
  private mappers: Map<string, DOMToCodeMapper> = new Map();

  async getMapper(projectId: string): Promise<DOMToCodeMapper> {
    if (!this.mappers.has(projectId)) {
      const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

      if (!project) {
        throw new Error('Project not found');
      }

      const mapper = new DOMToCodeMapper(project.repoPath);
      await mapper.indexProject();
      this.mappers.set(projectId, mapper);
    }

    return this.mappers.get(projectId)!;
  }

  async getElementContext(projectId: string, elementId: string): Promise<ElementContext | null> {
    const mapper = await this.getMapper(projectId);
    const mapping = mapper.getMapping(elementId);

    if (!mapping) {
      return null;
    }

    const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

    if (!project) {
      return null;
    }

    const fileContent = await fs.readFile(mapping.filePath, 'utf-8');
    const lines = fileContent.split('\n');
    const code = lines[mapping.line - 1] || '';

    return {
      filePath: mapping.filePath,
      line: mapping.line,
      column: mapping.column,
      code,
      className: mapping.className,
    };
  }

  async applyStyleEdit(
    projectId: string,
    elementId: string,
    changes: StyleChange
  ): Promise<ApplyResult> {
    try {
      const mapper = await this.getMapper(projectId);
      const mapping = mapper.getMapping(elementId);

      if (!mapping) {
        throw new Error('Element not found');
      }

      const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

      if (!project) {
        throw new Error('Project not found');
      }

      // Parse file
      const parser = new ASTParser(project.repoPath);
      const parsed = parser.parseFile(mapping.filePath);

      if (!parsed) {
        throw new Error('Failed to parse file');
      }

      // Read original content
      const originalContent = await fs.readFile(mapping.filePath, 'utf-8');

      // Apply style transformation
      const transformer = new StyleTransformer();
      const success = transformer.applyStyleChange(parsed.sourceFile, elementId, changes);

      if (!success) {
        throw new Error('Failed to apply style change');
      }

      // Generate patch
      const patchGenerator = new PatchGenerator();
      const patch = patchGenerator.generatePatch(
        mapping.filePath,
        originalContent,
        parsed.sourceFile
      );

      // Save file
      await parsed.sourceFile.save();

      return {
        success: true,
        patch: patch.diff,
        filePath: mapping.filePath,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async moveElement(
    projectId: string,
    elementId: string,
    targetIndex?: number,
    targetParentId?: string
  ): Promise<ApplyResult> {
    try {
      const mapper = await this.getMapper(projectId);
      const mapping = mapper.getMapping(elementId);

      if (!mapping) {
        throw new Error('Element not found');
      }

      const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

      if (!project) {
        throw new Error('Project not found');
      }

      // Parse file
      const parser = new ASTParser(project.repoPath);
      const parsed = parser.parseFile(mapping.filePath);

      if (!parsed) {
        throw new Error('Failed to parse file');
      }

      // Read original content
      const originalContent = await fs.readFile(mapping.filePath, 'utf-8');

      // Apply layout transformation
      const transformer = new LayoutTransformer();
      const changes: LayoutChange = targetIndex !== undefined
        ? { reorder: { fromIndex: 0, toIndex: targetIndex } }
        : {};

      const success = transformer.applyLayoutChange(parsed.sourceFile, elementId, changes);

      if (!success) {
        throw new Error('Failed to move element');
      }

      // Generate patch
      const patchGenerator = new PatchGenerator();
      const patch = patchGenerator.generatePatch(
        mapping.filePath,
        originalContent,
        parsed.sourceFile
      );

      // Save file
      await parsed.sourceFile.save();

      return {
        success: true,
        patch: patch.diff,
        filePath: mapping.filePath,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async applyLayoutEdit(
    projectId: string,
    elementId: string,
    layoutChanges: LayoutChange | Record<string, unknown>
  ): Promise<ApplyResult> {
    try {
      const mapper = await this.getMapper(projectId);
      const mapping = mapper.getMapping(elementId);

      if (!mapping) {
        throw new Error('Element not found');
      }

      const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

      if (!project) {
        throw new Error('Project not found');
      }

      // Parse file
      const parser = new ASTParser(project.repoPath);
      const parsed = parser.parseFile(mapping.filePath);

      if (!parsed) {
        throw new Error('Failed to parse file');
      }

      // Read original content
      const originalContent = await fs.readFile(mapping.filePath, 'utf-8');

      // Convert inspector values to LayoutChange format
      const normalizedChanges: LayoutChange = {};
      
      if ('flexDirection' in layoutChanges) {
        normalizedChanges.flexDirection = layoutChanges.flexDirection as 'row' | 'col';
      }
      if ('gap' in layoutChanges && layoutChanges.gap) {
        normalizedChanges.gap = layoutChanges.gap as string;
      }
      if ('justifyContent' in layoutChanges) {
        normalizedChanges.justifyContent = layoutChanges.justifyContent as string;
      }
      if ('alignItems' in layoutChanges) {
        normalizedChanges.alignItems = layoutChanges.alignItems as string;
      }
      if ('flexWrap' in layoutChanges) {
        normalizedChanges.flexWrap = layoutChanges.flexWrap as 'wrap' | 'nowrap';
      }
      if ('display' in layoutChanges) {
        normalizedChanges.display = layoutChanges.display as 'flex' | 'grid' | 'block';
      }

      // Apply layout transformation
      const transformer = new LayoutTransformer();
      const success = transformer.applyLayoutChange(parsed.sourceFile, elementId, normalizedChanges);

      if (!success) {
        throw new Error('Failed to apply layout change');
      }

      // Generate patch
      const patchGenerator = new PatchGenerator();
      const patch = patchGenerator.generatePatch(
        mapping.filePath,
        originalContent,
        parsed.sourceFile
      );

      // Save file
      await parsed.sourceFile.save();

      return {
        success: true,
        patch: patch.diff,
        filePath: mapping.filePath,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

export const astService = new ASTService();

