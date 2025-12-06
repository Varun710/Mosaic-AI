import { SourceFile } from 'ts-morph';
import { diffLines } from 'diff';

export interface Patch {
  filePath: string;
  originalContent: string;
  modifiedContent: string;
  diff: string;
  hunks: Hunk[];
}

export interface Hunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[];
}

export class PatchGenerator {
  generatePatch(
    filePath: string,
    originalContent: string,
    modifiedSourceFile: SourceFile
  ): Patch {
    const modifiedContent = modifiedSourceFile.getFullText();
    const diffResult = diffLines(originalContent, modifiedContent);

    const hunks: Hunk[] = [];
    let oldLine = 1;
    let newLine = 1;
    let currentHunk: string[] = [];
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
          } else {
            currentHunk.push(`+${line}`);
            newLine++;
          }
        }
      } else {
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

  private generateUnifiedDiff(
    filePath: string,
    originalContent: string,
    modifiedContent: string,
    hunks: Hunk[]
  ): string {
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

