import { SourceFile, Node, SyntaxKind } from 'ts-morph';

export interface StyleChange {
  className?: string;
  addClasses?: string[];
  removeClasses?: string[];
  replaceClasses?: Record<string, string>;
}

export class StyleTransformer {
  applyStyleChange(sourceFile: SourceFile, elementId: string, changes: StyleChange): boolean {
    // Find element by ID (simplified - in real implementation, would use mapping)
    const element = this.findElementById(sourceFile, elementId);
    if (!element) {
      return false;
    }

    const openingElement = element.getKind() === SyntaxKind.JsxElement
      ? (element as any).getOpeningElement()
      : element;

    if (!openingElement) {
      return false;
    }

    // Get or create className attribute
    let classNameAttr = openingElement
      .getAttributes()
      ?.find((attr: any) => attr.getName() === 'className');

    let currentClasses = '';
    if (classNameAttr) {
      const initializer = classNameAttr.getInitializer();
      if (initializer) {
        currentClasses = initializer.getText().replace(/['"]/g, '');
      }
    }

    // Apply changes
    let newClasses = this.modifyClasses(currentClasses, changes);

    // Update or create className attribute
    if (classNameAttr) {
      classNameAttr.getInitializer()?.replaceWithText(`"${newClasses}"`);
    } else {
      openingElement.addAttribute({
        name: 'className',
        initializer: `"${newClasses}"`,
      });
    }

    return true;
  }

  private modifyClasses(currentClasses: string, changes: StyleChange): string {
    let classes = currentClasses.split(/\s+/).filter(Boolean);

    // Remove classes
    if (changes.removeClasses) {
      classes = classes.filter((cls) => !changes.removeClasses!.includes(cls));
    }

    // Replace classes
    if (changes.replaceClasses) {
      classes = classes.map((cls) => changes.replaceClasses![cls] || cls);
    }

    // Add classes
    if (changes.addClasses) {
      classes.push(...changes.addClasses);
    }

    // Replace entire className if specified
    if (changes.className) {
      return changes.className;
    }

    return classes.join(' ');
  }

  private findElementById(sourceFile: SourceFile, elementId: string): Node | null {
    // Simplified - would use proper mapping in real implementation
    // This is a placeholder that would traverse the AST to find the element
    let found: Node | null = null;

    const visit = (node: Node) => {
      // Check if this node matches the elementId
      // In real implementation, would check data attributes or position
      node.getChildren().forEach(visit);
    };

    visit(sourceFile);
    return found;
  }
}

