import { ASTParser, JSXElement } from './parser.js';
import * as path from 'path';
import * as fs from 'fs/promises';

export interface ElementMapping {
  elementId: string;
  filePath: string;
  line: number;
  column: number;
  tagName?: string;
  className?: string;
}

export class DOMToCodeMapper {
  private parser: ASTParser;
  private mappings: Map<string, ElementMapping> = new Map();
  private projectRoot: string;

  constructor(projectRoot: string) {
    this.projectRoot = projectRoot;
    this.parser = new ASTParser(projectRoot);
  }

  async indexProject(): Promise<void> {
    this.mappings.clear();
    await this.indexDirectory(this.projectRoot);
  }

  private async indexDirectory(dirPath: string): Promise<void> {
    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);

        // Skip node_modules, .next, etc.
        if (entry.name.startsWith('.') || entry.name === 'node_modules') {
          continue;
        }

        if (entry.isDirectory()) {
          await this.indexDirectory(fullPath);
        } else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.jsx'))) {
          await this.indexFile(fullPath);
        }
      }
    } catch (error) {
      console.error(`Failed to index directory ${dirPath}:`, error);
    }
  }

  private async indexFile(filePath: string): Promise<void> {
    const parsed = this.parser.parseFile(filePath);
    if (!parsed) return;

    for (const element of parsed.elements) {
      this.mappings.set(element.id, {
        elementId: element.id,
        filePath: element.filePath,
        line: element.line,
        column: element.column,
        tagName: element.tagName,
        className: element.className,
      });
    }
  }

  getMapping(elementId: string): ElementMapping | undefined {
    return this.mappings.get(elementId);
  }

  getAllMappings(): ElementMapping[] {
    return Array.from(this.mappings.values());
  }

  async injectDataAttributes(): Promise<void> {
    // This would inject data-layerline-id attributes into JSX
    // For now, we'll rely on the mapping service
    // In a full implementation, this would modify the source files
  }
}

