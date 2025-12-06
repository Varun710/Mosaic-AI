import { db, projects, routes, elements } from '../db/drizzle.js';
import { eq, and } from 'drizzle-orm';
import { DOMToCodeMapper, ElementMapping } from '@mosaic-ai/ast';
import * as fs from 'fs/promises';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { astInstrumentationService } from './ast-instrumentation-service.js';
import { runtimeInjectionService } from './runtime-injection-service.js';

interface RouteInfo {
  path: string;
  name: string;
  entryComponent: string;
}

interface ElementInfo {
  elementId: string;
  filePath: string;
  astNodePath: any[];
  componentName?: string;
  parentElementId?: string;
  index?: number;
  route?: string;
}

class ProjectAnalysisService {
  /**
   * Analyze a project to discover routes and build element mapping index
   * @param projectId - Project ID
   * @param options - Analysis options
   * @param options.instrument - Whether to run AST instrumentation (default: false)
   * @param options.injectRuntime - Whether to inject Mosaic runtime (default: false)
   */
  async analyzeProject(
    projectId: string,
    options: { instrument?: boolean; injectRuntime?: boolean } = {}
  ): Promise<{
    routes: RouteInfo[];
    elements: ElementInfo[];
    instrumentation?: { filesModified: number; elementsInstrumented: number; errors: string[] };
    runtimeInjection?: { success: boolean; filePath: string; routerType: 'app' | 'pages'; error?: string };
  }> {
    const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);

    if (!project) {
      throw new Error('Project not found');
    }

    // Check if project is in error state
    if (project.status === 'ERROR') {
      throw new Error('Project is in error state. The repository may not have been cloned successfully.');
    }

    const projectPath = project.repoPath;

    // Validate project directory exists
    try {
      await fs.access(projectPath);
    } catch (error) {
      throw new Error(`Project directory does not exist: ${projectPath}. The repository may not have been cloned successfully.`);
    }

    // Discover routes
    const discoveredRoutes = await this.discoverRoutes(projectPath);

    // Build element mapping index
    const elementMappings = await this.buildElementIndex(projectPath, discoveredRoutes);

    // Store routes in database
    await this.storeRoutes(projectId, discoveredRoutes);

    // Store elements in database
    await this.storeElements(projectId, elementMappings);

    const result: {
      routes: RouteInfo[];
      elements: ElementInfo[];
      instrumentation?: { filesModified: number; elementsInstrumented: number; errors: string[] };
      runtimeInjection?: { success: boolean; filePath: string; routerType: 'app' | 'pages'; error?: string };
    } = {
      routes: discoveredRoutes,
      elements: elementMappings,
    };

    // Run AST instrumentation if requested
    if (options.instrument) {
      try {
        const instrumentationResult = await astInstrumentationService.instrumentProject(projectPath);
        result.instrumentation = instrumentationResult;
        console.log(`[${projectId}] AST instrumentation completed:`, {
          filesModified: instrumentationResult.filesModified,
          elementsInstrumented: instrumentationResult.elementsInstrumented,
        });
      } catch (error) {
        console.error(`[${projectId}] AST instrumentation failed:`, error);
        result.instrumentation = {
          filesModified: 0,
          elementsInstrumented: 0,
          errors: [error instanceof Error ? error.message : String(error)],
        };
      }
    }

    // Run runtime injection if requested
    if (options.injectRuntime) {
      try {
        const injectionResult = await runtimeInjectionService.injectRuntime(projectPath);
        result.runtimeInjection = injectionResult;
        console.log(`[${projectId}] Runtime injection completed:`, {
          success: injectionResult.success,
          filePath: injectionResult.filePath,
          routerType: injectionResult.routerType,
        });
      } catch (error) {
        console.error(`[${projectId}] Runtime injection failed:`, error);
        result.runtimeInjection = {
          success: false,
          filePath: '',
          routerType: 'app',
          error: error instanceof Error ? error.message : String(error),
        };
      }
    }

    return result;
  }

  /**
   * Discover Next.js routes from project structure
   */
  private async discoverRoutes(projectPath: string): Promise<RouteInfo[]> {
    const routesList: RouteInfo[] = [];
    const appDir = path.join(projectPath, 'app');
    const pagesDir = path.join(projectPath, 'pages');

    // Check for App Router (Next.js 13+)
    try {
      const appDirExists = await fs.access(appDir).then(() => true).catch(() => false);
      if (appDirExists) {
        const appRoutes = await this.discoverAppRouterRoutes(appDir, projectPath);
        routesList.push(...appRoutes);
      }
    } catch (error) {
      console.error('Error discovering App Router routes:', error);
    }

    // Check for Pages Router (legacy)
    try {
      const pagesDirExists = await fs.access(pagesDir).then(() => true).catch(() => false);
      if (pagesDirExists) {
        const pagesRoutes = await this.discoverPagesRouterRoutes(pagesDir, projectPath);
        routesList.push(...pagesRoutes);
      }
    } catch (error) {
      console.error('Error discovering Pages Router routes:', error);
    }

    // Always include root route
    if (routesList.length === 0 || !routesList.find(r => r.path === '/')) {
      routesList.unshift({
        path: '/',
        name: 'Home',
        entryComponent: appDir ? path.join(appDir, 'page.tsx') : path.join(pagesDir, 'index.tsx'),
      });
    }

    return routesList;
  }

  /**
   * Discover routes in App Router structure (app/ directory)
   */
  private async discoverAppRouterRoutes(
    appDir: string,
    projectPath: string
  ): Promise<RouteInfo[]> {
    const routesList: RouteInfo[] = [];

    const discover = async (dir: string, routePath: string = '/'): Promise<void> => {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });

        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          const relativePath = path.relative(appDir, fullPath);

          if (entry.isDirectory()) {
            // Directory becomes a route segment
            const segment = entry.name;
            const newRoutePath = routePath === '/' ? `/${segment}` : `${routePath}/${segment}`;
            await discover(fullPath, newRoutePath);
          } else if (entry.name === 'page.tsx' || entry.name === 'page.ts') {
            // Found a page component
            const routeName = this.formatRouteName(routePath);
            routesList.push({
              path: routePath,
              name: routeName,
              entryComponent: fullPath,
            });
          } else if (entry.name === 'layout.tsx' || entry.name === 'layout.ts') {
            // Layout files don't create routes but are part of the structure
            // We can track them if needed
          }
        }
      } catch (error) {
        console.error(`Error discovering routes in ${dir}:`, error);
      }
    };

    await discover(appDir);
    return routesList;
  }

  /**
   * Discover routes in Pages Router structure (pages/ directory)
   */
  private async discoverPagesRouterRoutes(
    pagesDir: string,
    projectPath: string
  ): Promise<RouteInfo[]> {
    const routesList: RouteInfo[] = [];

    const discover = async (dir: string, routePath: string = '/'): Promise<void> => {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });

        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          const relativePath = path.relative(pagesDir, fullPath);

          if (entry.isDirectory()) {
            // Directory becomes a route segment
            const segment = entry.name;
            const newRoutePath = routePath === '/' ? `/${segment}` : `${routePath}/${segment}`;
            await discover(fullPath, newRoutePath);
          } else if (
            entry.name.endsWith('.tsx') ||
            entry.name.endsWith('.ts') ||
            entry.name.endsWith('.jsx') ||
            entry.name.endsWith('.js')
          ) {
            // File becomes a route
            const fileName = entry.name.replace(/\.(tsx|ts|jsx|js)$/, '');
            let fileRoutePath: string;

            if (fileName === 'index') {
              fileRoutePath = routePath;
            } else if (fileName.startsWith('[') && fileName.endsWith(']')) {
              // Dynamic route: [id].tsx -> /:id
              const param = fileName.slice(1, -1);
              fileRoutePath = `${routePath}/:${param}`;
            } else {
              fileRoutePath = routePath === '/' ? `/${fileName}` : `${routePath}/${fileName}`;
            }

            const routeName = this.formatRouteName(fileRoutePath);
            routesList.push({
              path: fileRoutePath,
              name: routeName,
              entryComponent: fullPath,
            });
          }
        }
      } catch (error) {
        console.error(`Error discovering routes in ${dir}:`, error);
      }
    };

    await discover(pagesDir);
    return routesList;
  }

  /**
   * Format route path into a human-readable name
   */
  private formatRouteName(routePath: string): string {
    if (routePath === '/') {
      return 'Home';
    }

    // Remove leading slash and split by segments
    const segments = routePath
      .replace(/^\//, '')
      .split('/')
      .filter(Boolean);

    // Capitalize each segment and join
    return segments
      .map(segment => {
        // Handle dynamic routes [:id] -> Id
        if (segment.startsWith(':')) {
          return segment.slice(1).charAt(0).toUpperCase() + segment.slice(2);
        }
        return segment.charAt(0).toUpperCase() + segment.slice(1);
      })
      .join(' ');
  }

  /**
   * Build element mapping index for all routes
   */
  private async buildElementIndex(
    projectPath: string,
    routesList: RouteInfo[]
  ): Promise<ElementInfo[]> {
    const mapper = new DOMToCodeMapper(projectPath);
    await mapper.indexProject();

    const allMappings = mapper.getAllMappings();
    const elementInfos: ElementInfo[] = [];

    // Group elements by file and build hierarchy
    const elementsByFile = new Map<string, ElementMapping[]>();
    for (const mapping of allMappings) {
      if (!elementsByFile.has(mapping.filePath)) {
        elementsByFile.set(mapping.filePath, []);
      }
      elementsByFile.get(mapping.filePath)!.push(mapping);
    }

    // Find which route each file belongs to
    const routeByFile = new Map<string, string>();
    for (const route of routesList) {
      routeByFile.set(route.entryComponent, route.path);
    }

    // Build element info with hierarchy
    for (const [filePath, fileElements] of elementsByFile) {
      // Sort by line number to determine order
      fileElements.sort((a, b) => a.line - b.line || a.column - b.column);

      // Determine route
      let elementRoute: string | undefined;
      for (const [entryComponent, routePath] of routeByFile) {
        if (filePath === entryComponent || filePath.startsWith(path.dirname(entryComponent))) {
          elementRoute = routePath;
          break;
        }
      }

      // Build hierarchy (simple approach: elements on same line are siblings)
      for (let i = 0; i < fileElements.length; i++) {
        const element = fileElements[i];
        const astNodePath = [i]; // Simplified AST path

        // Try to find parent (previous element that contains this one)
        let parentElementId: string | undefined;
        for (let j = i - 1; j >= 0; j--) {
          const potentialParent = fileElements[j];
          if (potentialParent.line < element.line) {
            parentElementId = potentialParent.elementId;
            break;
          }
        }

        elementInfos.push({
          elementId: element.elementId,
          filePath: element.filePath,
          astNodePath,
          componentName: element.tagName,
          parentElementId,
          index: i,
          route: elementRoute,
        });
      }
    }

    return elementInfos;
  }

  /**
   * Store discovered routes in database
   */
  private async storeRoutes(projectId: string, routesList: RouteInfo[]): Promise<void> {
    // Delete existing routes for this project
    await db.delete(routes).where(eq(routes.projectId, projectId));

    // Insert new routes
    if (routesList.length > 0) {
      await db.insert(routes).values(
        routesList.map(route => ({
          id: randomUUID(),
          projectId,
          path: route.path,
          name: route.name,
          entryComponent: route.entryComponent,
        }))
      );
    }
  }

  /**
   * Store element mappings in database
   */
  private async storeElements(projectId: string, elementInfos: ElementInfo[]): Promise<void> {
    // Delete existing elements for this project
    await db.delete(elements).where(eq(elements.projectId, projectId));

    // Insert new elements
    if (elementInfos.length > 0) {
      await db.insert(elements).values(
        elementInfos.map(element => ({
          id: randomUUID(),
          projectId,
          elementId: element.elementId,
          filePath: element.filePath,
          astNodePath: element.astNodePath,
          componentName: element.componentName,
          parentElementId: element.parentElementId,
          index: element.index,
          route: element.route,
        }))
      );
    }
  }

  /**
   * Get all routes for a project
   */
  async getRoutes(projectId: string): Promise<RouteInfo[]> {
    try {
      const dbRoutes = await db.select().from(routes).where(eq(routes.projectId, projectId));

      return dbRoutes.map(route => ({
        path: route.path,
        name: route.name,
        entryComponent: route.entryComponent || '',
      }));
    } catch (error) {
      console.error('Error getting routes from database:', error);
      // Return empty array if there's an error (e.g., project not analyzed yet)
      return [];
    }
  }

  /**
   * Get element tree for a specific route
   */
  async getRouteElements(projectId: string, routePath: string): Promise<ElementInfo[]> {
    try {
      const dbElements = await db
        .select()
        .from(elements)
        .where(and(eq(elements.projectId, projectId), eq(elements.route, routePath)));

      return dbElements.map(element => ({
        elementId: element.elementId,
        filePath: element.filePath,
        astNodePath: (element.astNodePath as any) || [],
        componentName: element.componentName || undefined,
        parentElementId: element.parentElementId || undefined,
        index: element.index || undefined,
        route: element.route || undefined,
      }));
    } catch (error) {
      console.error('Error getting route elements from database:', error);
      // Return empty array if there's an error (e.g., project not analyzed yet)
      return [];
    }
  }
}

export const projectAnalysisService = new ProjectAnalysisService();

