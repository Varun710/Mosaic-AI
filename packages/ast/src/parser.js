"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ASTParser = void 0;
const ts_morph_1 = require("ts-morph");
const path = __importStar(require("path"));
class ASTParser {
    project;
    fileCache = new Map();
    constructor(projectRoot) {
        this.project = new ts_morph_1.Project({
            tsConfigFilePath: path.join(projectRoot, 'tsconfig.json'),
            skipAddingFilesFromTsConfig: true,
        });
    }
    parseFile(filePath) {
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
        }
        catch (error) {
            console.error(`Failed to parse file ${filePath}:`, error);
            return null;
        }
    }
    extractJSXElements(sourceFile, filePath) {
        const elements = [];
        const visit = (node) => {
            if (node.getKind() === ts_morph_1.SyntaxKind.JsxElement || node.getKind() === ts_morph_1.SyntaxKind.JsxSelfClosingElement) {
                const startLine = node.getStartLineNumber();
                const startPos = node.getStart();
                const lineAndColumn = node.getSourceFile().getLineAndColumnAtPos(startPos);
                const startColumn = lineAndColumn.column;
                // Extract tag name
                const tagName = node.getKind() === ts_morph_1.SyntaxKind.JsxElement
                    ? node.getOpeningElement()?.getTagNameNode()?.getText()
                    : node.getTagNameNode()?.getText();
                // Extract className
                const className = this.extractClassName(node);
                // Generate deterministic ID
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
    extractClassName(node) {
        try {
            const openingElement = node.getKind() === ts_morph_1.SyntaxKind.JsxElement
                ? node.getOpeningElement()
                : node;
            const classNameAttr = openingElement
                ?.getAttributes()
                ?.find((attr) => attr.getName() === 'className');
            if (classNameAttr) {
                const initializer = classNameAttr.getInitializer();
                if (initializer) {
                    return initializer.getText().replace(/['"]/g, '');
                }
            }
        }
        catch {
            // Ignore errors
        }
        return undefined;
    }
    generateElementId(filePath, line, column, tagName) {
        const base = `${filePath}:${line}:${column}`;
        return `mosaic_${Buffer.from(base).toString('base64url').substring(0, 16)}`;
    }
    getSourceFile(filePath) {
        return this.fileCache.get(filePath);
    }
    clearCache() {
        this.fileCache.clear();
        this.project = new ts_morph_1.Project();
    }
}
exports.ASTParser = ASTParser;
