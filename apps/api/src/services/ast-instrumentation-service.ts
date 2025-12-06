import { ASTParser, JSXElement } from '@mosaic-ai/ast';
import * as fs from 'fs/promises';
import * as path from 'path';
import { Project, SourceFile, Node, SyntaxKind } from 'ts-morph';
import { randomUUID } from 'crypto';

interface InstrumentationResult {
  filesModified: number;
  elementsInstrumented: number;
  errors: string[];
}

/**
 * Service for instrumenting JSX files with data-mosaic-id attributes
 */
class ASTInstrumentationService {
  /**
   * Instrument a project by adding data-mosaic-id attributes to JSX elements
   */
  async instrumentProject(projectPath: string): Promise<InstrumentationResult> {
    const parser = new ASTParser(projectPath);
    const result: InstrumentationResult = {
      filesModified: 0,
      elementsInstrumented: 0,
      errors: [],
    };

    // Find all TSX/JSX files
    const files = await this.findJSXFiles(projectPath);
    
    for (const filePath of files) {
      try {
        const parsed = parser.parseFile(filePath);
        if (!parsed || parsed.elements.length === 0) {
          continue;
        }

        // Get source file from parser
        const sourceFile = parsed.sourceFile;
        let modified = false;
        let elementsInstrumented = 0;

        // Process each JSX element
        for (const element of parsed.elements) {
          // Check if element already has data-mosaic-id
          const hasDataMosaicId = this.hasDataMosaicIdAttribute(element.node);
          
          if (!hasDataMosaicId) {
            // Inject data-mosaic-id attribute
            const success = this.injectDataMosaicId(element.node, element.id);
            if (success) {
              elementsInstrumented++;
              modified = true;
            }
          }
        }

        // NOTE: We do NOT save source files to avoid polluting Git diffs
        // Instrumentation should happen at build-time via webpack plugin (future work)
        // For now, this service only tracks what would be instrumented
        if (modified) {
          // Don't save - this prevents source file pollution
          // await sourceFile.save(); // DISABLED: Prevents Git diff pollution
          result.filesModified++;
          result.elementsInstrumented += elementsInstrumented;
        }
      } catch (error) {
        const errorMsg = `Failed to instrument ${filePath}: ${error instanceof Error ? error.message : String(error)}`;
        result.errors.push(errorMsg);
        console.error(errorMsg);
      }
    }

    return result;
  }

  /**
   * Check if a JSX node already has a data-mosaic-id attribute
   */
  private hasDataMosaicIdAttribute(node: Node): boolean {
    try {
      const openingElement = node.getKind() === SyntaxKind.JsxElement
        ? (node as any).getOpeningElement()
        : node;

      if (!openingElement) {
        return false;
      }

      const attributes = openingElement.getAttributes();
      if (!attributes) {
        return false;
      }

      return attributes.some((attr: any) => {
        const name = attr.getName();
        return name === 'data-mosaic-id' || name === 'dataMosaicId';
      });
    } catch {
      return false;
    }
  }

  /**
   * Inject data-mosaic-id attribute into a JSX node
   */
  private injectDataMosaicId(node: Node, elementId: string): boolean {
    try {
      const openingElement = node.getKind() === SyntaxKind.JsxElement
        ? (node as any).getOpeningElement()
        : node;

      if (!openingElement) {
        return false;
      }

      // Check if already has the attribute
      if (this.hasDataMosaicIdAttribute(node)) {
        return false;
      }

      // Add the attribute
      openingElement.addAttribute({
        name: 'data-mosaic-id',
        initializer: `"${elementId}"`,
      });

      return true;
    } catch (error) {
      console.error(`Failed to inject data-mosaic-id:`, error);
      return false;
    }
  }

  /**
   * Find all JSX/TSX files in a project directory
   */
  private async findJSXFiles(projectPath: string): Promise<string[]> {
    const files: string[] = [];
    const skipDirs = ['node_modules', '.next', '.git', 'dist', 'build', '.turbo'];

    const walk = async (dir: string): Promise<void> => {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });

        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);

          // Skip hidden files and directories
          if (entry.name.startsWith('.')) {
            continue;
          }

          // Skip known directories
          if (entry.isDirectory() && skipDirs.includes(entry.name)) {
            continue;
          }

          if (entry.isDirectory()) {
            await walk(fullPath);
          } else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.jsx'))) {
            files.push(fullPath);
          }
        }
      } catch (error) {
        console.error(`Failed to read directory ${dir}:`, error);
      }
    };

    await walk(projectPath);
    return files;
  }
}

export const astInstrumentationService = new ASTInstrumentationService();

