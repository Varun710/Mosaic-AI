import * as path from 'path';

/**
 * Validate that a file path is within allowed project directory
 */
export function validateFilePath(filePath: string, projectRoot: string): boolean {
  const resolvedPath = path.resolve(projectRoot, filePath);
  const resolvedRoot = path.resolve(projectRoot);
  
  // Ensure the resolved path is within the project root
  return resolvedPath.startsWith(resolvedRoot);
}

/**
 * Sanitize user input to prevent path traversal
 */
export function sanitizePath(input: string): string {
  // Remove any path traversal attempts
  return input
    .replace(/\.\./g, '')
    .replace(/\/\//g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
}

/**
 * Validate GitHub repository URL
 */
export function validateRepoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'github.com' || parsed.hostname.endsWith('.github.com'))
    );
  } catch {
    return false;
  }
}

/**
 * Sanitize commit message
 */
export function sanitizeCommitMessage(message: string): string {
  // Remove control characters and limit length
  return message
    .replace(/[\x00-\x1F\x7F]/g, '')
    .trim()
    .substring(0, 500);
}

