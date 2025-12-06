"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StyleTransformer = void 0;
const ts_morph_1 = require("ts-morph");
class StyleTransformer {
    applyStyleChange(sourceFile, elementId, changes) {
        // Find element by ID (simplified - in real implementation, would use mapping)
        const element = this.findElementById(sourceFile, elementId);
        if (!element) {
            return false;
        }
        const openingElement = element.getKind() === ts_morph_1.SyntaxKind.JsxElement
            ? element.getOpeningElement()
            : element;
        if (!openingElement) {
            return false;
        }
        // Get or create className attribute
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
        // Apply changes
        let newClasses = this.modifyClasses(currentClasses, changes);
        // Update or create className attribute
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
    modifyClasses(currentClasses, changes) {
        let classes = currentClasses.split(/\s+/).filter(Boolean);
        // Remove classes
        if (changes.removeClasses) {
            classes = classes.filter((cls) => !changes.removeClasses.includes(cls));
        }
        // Replace classes
        if (changes.replaceClasses) {
            classes = classes.map((cls) => changes.replaceClasses[cls] || cls);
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
    findElementById(sourceFile, elementId) {
        // Simplified - would use proper mapping in real implementation
        // This is a placeholder that would traverse the AST to find the element
        let found = null;
        const visit = (node) => {
            // Check if this node matches the elementId
            // In real implementation, would check data attributes or position
            node.getChildren().forEach(visit);
        };
        visit(sourceFile);
        return found;
    }
}
exports.StyleTransformer = StyleTransformer;
