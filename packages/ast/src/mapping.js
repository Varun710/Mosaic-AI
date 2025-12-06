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
exports.DOMToCodeMapper = void 0;
const parser_js_1 = require("./parser.js");
const path = __importStar(require("path"));
const fs = __importStar(require("fs/promises"));
class DOMToCodeMapper {
    parser;
    mappings = new Map();
    projectRoot;
    constructor(projectRoot) {
        this.projectRoot = projectRoot;
        this.parser = new parser_js_1.ASTParser(projectRoot);
    }
    async indexProject() {
        this.mappings.clear();
        await this.indexDirectory(this.projectRoot);
    }
    async indexDirectory(dirPath) {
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
                }
                else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.jsx'))) {
                    await this.indexFile(fullPath);
                }
            }
        }
        catch (error) {
            console.error(`Failed to index directory ${dirPath}:`, error);
        }
    }
    async indexFile(filePath) {
        const parsed = this.parser.parseFile(filePath);
        if (!parsed)
            return;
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
    getMapping(elementId) {
        return this.mappings.get(elementId);
    }
    getAllMappings() {
        return Array.from(this.mappings.values());
    }
    async injectDataAttributes() {
        // This would inject data-layerline-id attributes into JSX
        // For now, we'll rely on the mapping service
        // In a full implementation, this would modify the source files
    }
}
exports.DOMToCodeMapper = DOMToCodeMapper;
