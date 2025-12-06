import { SourceFile, Node, SyntaxKind } from 'ts-morph';

export interface LayoutChange {
  reorder?: {
    fromIndex: number;
    toIndex: number;
  };
  wrap?: {
    containerTag: string;
    containerClasses?: string;
  };
  unwrap?: boolean;
  modifyParent?: {
    addClasses?: string[];
    removeClasses?: string[];
  };
  flexDirection?: 'row' | 'col';
  gap?: string;
  justifyContent?: string;
  alignItems?: string;
  flexWrap?: 'wrap' | 'nowrap';
  display?: 'flex' | 'grid' | 'block';
}

export class LayoutTransformer {
  applyLayoutChange(sourceFile: SourceFile, elementId: string, changes: LayoutChange): boolean {
    const element = this.findElementById(sourceFile, elementId);
    if (!element) {
      return false;
    }

    if (changes.reorder) {
      return this.reorderElement(element, changes.reorder);
    }

    if (changes.wrap) {
      return this.wrapElement(element, changes.wrap);
    }

    if (changes.unwrap) {
      return this.unwrapElement(element);
    }

    if (changes.modifyParent) {
      return this.modifyParent(element, changes.modifyParent);
    }

    // Apply layout properties directly to element
    if (changes.flexDirection || changes.gap || changes.justifyContent || 
        changes.alignItems || changes.flexWrap || changes.display) {
      return this.applyLayoutProperties(element, changes);
    }

    return false;
  }

  private applyLayoutProperties(element: Node, changes: LayoutChange): boolean {
    const openingElement = element.getKind() === SyntaxKind.JsxElement
      ? (element as any).getOpeningElement()
      : element;

    if (!openingElement) {
      return false;
    }

    // Get current className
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

    let classes = currentClasses.split(/\s+/).filter(Boolean);

    // Remove existing layout classes
    classes = classes.filter(cls => 
      !cls.startsWith('flex-') &&
      !cls.startsWith('gap-') &&
      !cls.startsWith('justify-') &&
      !cls.startsWith('items-') &&
      cls !== 'flex' &&
      cls !== 'grid' &&
      cls !== 'block' &&
      cls !== 'flex-wrap' &&
      cls !== 'flex-nowrap'
    );

    // Add new layout classes
    if (changes.display === 'flex') {
      classes.push('flex');
    } else if (changes.display === 'grid') {
      classes.push('grid');
    } else if (changes.display === 'block') {
      classes.push('block');
    }

    if (changes.flexDirection === 'col') {
      classes.push('flex-col');
    } else if (changes.flexDirection === 'row') {
      classes.push('flex-row');
    }

    if (changes.gap) {
      classes.push(changes.gap);
    }

    if (changes.justifyContent) {
      classes.push(`justify-${changes.justifyContent}`);
    }

    if (changes.alignItems) {
      classes.push(`items-${changes.alignItems}`);
    }

    if (changes.flexWrap === 'wrap') {
      classes.push('flex-wrap');
    } else if (changes.flexWrap === 'nowrap') {
      classes.push('flex-nowrap');
    }

    const newClasses = classes.join(' ');

    // Update className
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

  private reorderElement(element: Node, reorder: { fromIndex: number; toIndex: number }): boolean {
    const parent = element.getParent();
    if (!parent) return false;

    // Find children array
    const children = this.getChildrenArray(parent);
    if (!children) return false;

    // Reorder
    const [moved] = children.splice(reorder.fromIndex, 1);
    children.splice(reorder.toIndex, 0, moved);

    return true;
  }

  private wrapElement(element: Node, wrap: { containerTag: string; containerClasses?: string }): boolean {
    // Create wrapper element
    const wrapperClasses = wrap.containerClasses || '';
    const wrapperCode = `<${wrap.containerTag} className="${wrapperClasses}">\n${element.getText()}\n</${wrap.containerTag}>`;

    // Replace element with wrapped version
    element.replaceWithText(wrapperCode);
    return true;
  }

  private unwrapElement(element: Node): boolean {
    const parent = element.getParent();
    if (!parent) return false;

    // Get children of element
    const children = this.getChildrenArray(element);
    if (!children || children.length === 0) return false;

    // Replace element with its children
    const childrenText = children.map((child) => child.getText()).join('\n');
    element.replaceWithText(childrenText);
    return true;
  }

  private modifyParent(element: Node, modify: { addClasses?: string[]; removeClasses?: string[] }): boolean {
    const parent = element.getParent();
    if (!parent) return false;

    const openingElement = parent.getKind() === SyntaxKind.JsxElement
      ? (parent as any).getOpeningElement()
      : parent;

    if (!openingElement) return false;

    // Get current className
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

    // Modify classes
    let classes = currentClasses.split(/\s+/).filter(Boolean);
    if (modify.removeClasses) {
      classes = classes.filter((cls) => !modify.removeClasses!.includes(cls));
    }
    if (modify.addClasses) {
      classes.push(...modify.addClasses);
    }

    const newClasses = classes.join(' ');

    // Update className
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

  private getChildrenArray(node: Node): Node[] | null {
    // Simplified - would properly extract JSX children in real implementation
    return node.getChildren();
  }

  private findElementById(sourceFile: SourceFile, elementId: string): Node | null {
    // Simplified - would use proper mapping in real implementation
    return null;
  }
}

