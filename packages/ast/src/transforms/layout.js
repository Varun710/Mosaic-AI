"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LayoutTransformer = void 0;
const ts_morph_1 = require("ts-morph");
class LayoutTransformer {
    applyLayoutChange(sourceFile, elementId, changes) {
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
        return false;
    }
    reorderElement(element, reorder) {
        const parent = element.getParent();
        if (!parent)
            return false;
        // Find children array
        const children = this.getChildrenArray(parent);
        if (!children)
            return false;
        // Reorder
        const [moved] = children.splice(reorder.fromIndex, 1);
        children.splice(reorder.toIndex, 0, moved);
        return true;
    }
    wrapElement(element, wrap) {
        // Create wrapper element
        const wrapperClasses = wrap.containerClasses || '';
        const wrapperCode = `<${wrap.containerTag} className="${wrapperClasses}">\n${element.getText()}\n</${wrap.containerTag}>`;
        // Replace element with wrapped version
        element.replaceWithText(wrapperCode);
        return true;
    }
    unwrapElement(element) {
        const parent = element.getParent();
        if (!parent)
            return false;
        // Get children of element
        const children = this.getChildrenArray(element);
        if (!children || children.length === 0)
            return false;
        // Replace element with its children
        const childrenText = children.map((child) => child.getText()).join('\n');
        element.replaceWithText(childrenText);
        return true;
    }
    modifyParent(element, modify) {
        const parent = element.getParent();
        if (!parent)
            return false;
        const openingElement = parent.getKind() === ts_morph_1.SyntaxKind.JsxElement
            ? parent.getOpeningElement()
            : parent;
        if (!openingElement)
            return false;
        // Get current className
        let classNameAttr = openingElement
            .getAttributes()
            ?.find((attr) => attr.getName() === 'className');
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
            classes = classes.filter((cls) => !modify.removeClasses.includes(cls));
        }
        if (modify.addClasses) {
            classes.push(...modify.addClasses);
        }
        const newClasses = classes.join(' ');
        // Update className
        if (classNameAttr) {
            classNameAttr.getInitializer()?.replaceWithText(`"${newClasses}"`);
        }
        else {
            openingElement.addAttribute({
                name: 'className',
                initializer: `"${newClasses}"`,
            });
        }
        return true;
    }
    getChildrenArray(node) {
        // Simplified - would properly extract JSX children in real implementation
        return node.getChildren();
    }
    findElementById(sourceFile, elementId) {
        // Simplified - would use proper mapping in real implementation
        return null;
    }
}
exports.LayoutTransformer = LayoutTransformer;
