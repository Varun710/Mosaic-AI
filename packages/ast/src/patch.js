"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PatchGenerator = void 0;
const diff_1 = require("diff");
class PatchGenerator {
    generatePatch(filePath, originalContent, modifiedSourceFile) {
        const modifiedContent = modifiedSourceFile.getFullText();
        const diffResult = (0, diff_1.diffLines)(originalContent, modifiedContent);
        const hunks = [];
        let oldLine = 1;
        let newLine = 1;
        let currentHunk = [];
        let hunkOldStart = 0;
        let hunkNewStart = 0;
        for (const part of diffResult) {
            const lines = part.value.split('\n');
            if (lines[lines.length - 1] === '') {
                lines.pop();
            }
            if (part.added || part.removed) {
                if (currentHunk.length === 0) {
                    hunkOldStart = oldLine;
                    hunkNewStart = newLine;
                }
                for (const line of lines) {
                    if (part.removed) {
                        currentHunk.push(`-${line}`);
                        oldLine++;
                    }
                    else {
                        currentHunk.push(`+${line}`);
                        newLine++;
                    }
                }
            }
            else {
                if (currentHunk.length > 0) {
                    hunks.push({
                        oldStart: hunkOldStart,
                        oldLines: currentHunk.filter((l) => l.startsWith('-')).length,
                        newStart: hunkNewStart,
                        newLines: currentHunk.filter((l) => l.startsWith('+')).length,
                        lines: currentHunk,
                    });
                    currentHunk = [];
                }
                oldLine += lines.length;
                newLine += lines.length;
            }
        }
        if (currentHunk.length > 0) {
            hunks.push({
                oldStart: hunkOldStart,
                oldLines: currentHunk.filter((l) => l.startsWith('-')).length,
                newStart: hunkNewStart,
                newLines: currentHunk.filter((l) => l.startsWith('+')).length,
                lines: currentHunk,
            });
        }
        // Generate unified diff format
        const diff = this.generateUnifiedDiff(filePath, originalContent, modifiedContent, hunks);
        return {
            filePath,
            originalContent,
            modifiedContent,
            diff,
            hunks,
        };
    }
    generateUnifiedDiff(filePath, originalContent, modifiedContent, hunks) {
        const originalLines = originalContent.split('\n');
        const modifiedLines = modifiedContent.split('\n');
        let diff = `--- ${filePath}\n+++ ${filePath}\n`;
        for (const hunk of hunks) {
            diff += `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@\n`;
            diff += hunk.lines.map((line) => `${line}\n`).join('');
        }
        return diff;
    }
}
exports.PatchGenerator = PatchGenerator;
