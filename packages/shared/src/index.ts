// Shared types and utilities
export interface Project {
  id: string;
  name: string;
  repoUrl: string;
  repoBranch: string;
  status: string;
}

export interface Element {
  id: string;
  filePath: string;
  line: number;
  column: number;
}

