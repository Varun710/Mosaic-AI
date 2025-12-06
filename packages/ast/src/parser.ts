import { Project, SourceFile, Node, SyntaxKind } from 'ts-morph';
import * as path from 'path';
import { createHash } from 'crypto';

export interface ParsedFile {
  filePath: string;
  sourceFile: SourceFile;
  elements: JSXElement[];
}

export interface JSXElement {
  id: string;
  node: Node;
  filePath: string;
  line: number;
  column: number;
  tagName?: string;
  className?: string;
}

export class ASTParser {
  private project: Project;
  private fileCache: Map<string, SourceFile> = new Map();
  private projectRoot: string;

  constructor(projectRoot: string) {
    this.projectRoot = projectRoot;
    this.project = new Project({
      tsConfigFilePath: path.join(projectRoot, 'tsconfig.json'),
      skipAddingFilesFromTsConfig: true,
    });
  }

  parseFile(filePath: string): ParsedFile | null {
    try {
      let sourceFile = this.fileCache.get(filePath);
      if (!sourceFile) {
        sourceFile = this.project.addSourceFileAtPath(filePath);
        this.fileCache.set(filePath, sourceFile);
      }

      const elements = this.extractJSXElements(sourceFile, filePath);
      return {
        filePath,
        sourceFile,
        elements,
      };
    } catch (error) {
      console.error(`Failed to parse file ${filePath}:`, error);
      return null;
    }
  }

  private extractJSXElements(sourceFile: SourceFile, filePath: string): JSXElement[] {
    const elements: JSXElement[] = [];

    const visit = (node: Node) => {
      if (node.getKind() === SyntaxKind.JsxElement || node.getKind() === SyntaxKind.JsxSelfClosingElement) {
        // Check if we should instrument this element
        if (!this.shouldInstrument(node)) {
          node.getChildren().forEach(visit);
          return;
        }

        const startLine = node.getStartLineNumber();
        const startPos = node.getStart();
        const lineAndColumn = node.getSourceFile().getLineAndColumnAtPos(startPos);
        const startColumn = lineAndColumn.column;

        // Extract tag name
        const tagName = node.getKind() === SyntaxKind.JsxElement
          ? (node as any).getOpeningElement()?.getTagNameNode()?.getText()
          : (node as any).getTagNameNode()?.getText();

        // Extract className
        const className = this.extractClassName(node);

        // Generate deterministic ID using relative path
        const id = this.generateElementId(filePath, startLine, startColumn, tagName);

        elements.push({
          id,
          node,
          filePath,
          line: startLine,
          column: startColumn,
          tagName,
          className,
        });
      }

      node.getChildren().forEach(visit);
    };

    visit(sourceFile);
    return elements;
  }

  private extractClassName(node: Node): string | undefined {
    try {
      const openingElement = node.getKind() === SyntaxKind.JsxElement
        ? (node as any).getOpeningElement()
        : node;

      const classNameAttr = openingElement
        ?.getAttributes()
        ?.find((attr: any) => attr.getName() === 'className');

      if (classNameAttr) {
        const initializer = classNameAttr.getInitializer();
        if (initializer) {
          return initializer.getText().replace(/['"]/g, '');
        }
      }
    } catch {
      // Ignore errors
    }
    return undefined;
  }

  /**
   * Check if an element should be instrumented
   * Skips primitive elements like icons, spans without className, etc.
   */
  private shouldInstrument(node: Node): boolean {
    try {
      const openingElement = node.getKind() === SyntaxKind.JsxElement
        ? (node as any).getOpeningElement()
        : node;

      if (!openingElement) {
        return false;
      }

      // Extract tag name
      const tagName = node.getKind() === SyntaxKind.JsxElement
        ? (node as any).getOpeningElement()?.getTagNameNode()?.getText()
        : (node as any).getTagNameNode()?.getText();

      if (!tagName) {
        return false;
      }

      // Always instrument custom components (PascalCase)
      const isCustomComponent = /^[A-Z]/.test(tagName);
      if (isCustomComponent) {
        return true;
      }

      // Extract className once
      const className = this.extractClassName(node);

      // For HTML elements, check for meaningful attributes
      const attributes = openingElement.getAttributes();
      if (attributes && attributes.length > 0) {
        // Check for meaningful attributes
        const meaningfulAttrs = ['className', 'id', 'data-', 'onClick', 'onChange', 'href', 'src'];
        const hasMeaningfulAttr = attributes.some((attr: any) => {
          const name = attr.getName();
          return meaningfulAttrs.some(meaningful => name.includes(meaningful));
        });
        
        if (hasMeaningfulAttr) {
          return true;
        }
      }

      // Skip primitive SVG/icon elements without className
      const tagLower = tagName.toLowerCase();
      const iconPatterns = ['icon', 'svg', 'path', 'circle', 'rect', 'line', 'polygon'];
      if (iconPatterns.some(pattern => tagLower.includes(pattern))) {
        // Skip if no className (icons without styling are not meaningful)
        return !!className;
      }

      // Skip elements without className or meaningful props
      return !!className;
    } catch {
      // On error, be conservative and instrument
      return true;
    }
  }

  /**
   * Generate a unique, deterministic ID for a JSX element
   * Uses relative file path and SHA-256 hash for uniqueness
   */
  private generateElementId(
    filePath: string,
    line: number,
    column: number,
    tagName?: string
  ): string {
    // Use relative path from project root for portability
    const relativePath = path.relative(this.projectRoot, filePath);
    
    // Create a unique base string
    const base = `${relativePath}:${line}:${column}${tagName ? `:${tagName}` : ''}`;
    
    // Generate SHA-256 hash (deterministic but unique)
    const hash = createHash('sha256').update(base).digest('hex');
    
    // Use first 32 chars of hash (64 chars total, but 32 is enough for uniqueness)
    return `mosaic_${hash.substring(0, 32)}`;
  }

  getSourceFile(filePath: string): SourceFile | undefined {
    return this.fileCache.get(filePath);
  }

  clearCache(): void {
    this.fileCache.clear();
    this.project = new Project();
  }
}

