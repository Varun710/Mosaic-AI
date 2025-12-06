import * as fs from 'fs/promises';
import * as path from 'path';
import { Project, SourceFile, SyntaxKind } from 'ts-morph';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

interface InjectionResult {
  success: boolean;
  filePath: string;
  routerType: 'app' | 'pages';
  error?: string;
}

/**
 * Service for injecting MosaicRuntime component into Next.js apps
 */
class RuntimeInjectionService {
  /**
   * Inject MosaicRuntime into a Next.js project
   */
  async injectRuntime(projectPath: string): Promise<InjectionResult> {
    // Detect router type
    const appRouterPath = path.join(projectPath, 'app');
    const pagesRouterPath = path.join(projectPath, 'pages');

    let appRouterExists = false;
    let pagesRouterExists = false;

    try {
      await fs.access(appRouterPath);
      appRouterExists = true;
    } catch {
      // App router doesn't exist
    }

    try {
      await fs.access(pagesRouterPath);
      pagesRouterExists = true;
    } catch {
      // Pages router doesn't exist
    }

    if (appRouterExists) {
      return await this.injectIntoAppRouter(projectPath);
    } else if (pagesRouterExists) {
      return await this.injectIntoPagesRouter(projectPath);
    } else {
      return {
        success: false,
        filePath: '',
        routerType: 'app',
        error: 'Neither App Router nor Pages Router found',
      };
    }
  }

  /**
   * Copy runtime script to project's public folder
   */
  private async copyRuntimeScript(projectPath: string): Promise<void> {
    try {
      // Get path to runtime script
      const __filename = fileURLToPath(import.meta.url);
      const __dirname = dirname(__filename);
      const runtimeScriptPath = resolve(__dirname, '../../../packages/mosaic-runtime/src/runtime.ts');
      
      // Read runtime script
      const runtimeCode = await fs.readFile(runtimeScriptPath, 'utf-8');
      
      // Create public directory if it doesn't exist
      const publicDir = path.join(projectPath, 'public');
      try {
        await fs.access(publicDir);
      } catch {
        await fs.mkdir(publicDir, { recursive: true });
      }
      
      // Write runtime script to public folder
      const publicRuntimePath = path.join(publicDir, 'mosaic-runtime.js');
      await fs.writeFile(publicRuntimePath, runtimeCode);
    } catch (error) {
      console.error('Failed to copy runtime script:', error);
      // Don't throw - script injection can still work if served from API
    }
  }

  /**
   * Inject into App Router (app/layout.tsx)
   */
  private async injectIntoAppRouter(projectPath: string): Promise<InjectionResult> {
    // Copy runtime script to public folder
    await this.copyRuntimeScript(projectPath);
    const layoutPath = path.join(projectPath, 'app', 'layout.tsx');
    const layoutPathJS = path.join(projectPath, 'app', 'layout.js');

    let layoutFile: string;
    let isTypeScript = true;

    try {
      await fs.access(layoutPath);
      layoutFile = layoutPath;
    } catch {
      try {
        await fs.access(layoutPathJS);
        layoutFile = layoutPathJS;
        isTypeScript = false;
      } catch {
        // Create layout file if it doesn't exist
        layoutFile = layoutPath;
        await this.createAppRouterLayout(layoutFile, isTypeScript);
        return {
          success: true,
          filePath: layoutFile,
          routerType: 'app',
        };
      }
    }

    // Read and modify existing layout
    const project = new Project({
      tsConfigFilePath: path.join(projectPath, 'tsconfig.json'),
      skipAddingFilesFromTsConfig: true,
    });

    const sourceFile = project.addSourceFileAtPath(layoutFile);
    
    // Check if script tag is already injected
    const sourceText = sourceFile.getFullText();
    if (sourceText.includes('mosaic-runtime.js') || sourceText.includes('mosaic-runtime')) {
      // Already injected
      return {
        success: true,
        filePath: layoutFile,
        routerType: 'app',
      };
    }

    // Find the default export function
    const defaultExport = sourceFile.getDefaultExportSymbol();
    if (!defaultExport) {
      return {
        success: false,
        filePath: layoutFile,
        routerType: 'app',
        error: 'No default export found in layout file',
      };
    }

    const defaultExportNode = defaultExport.getValueDeclaration();
    if (!defaultExportNode) {
      return {
        success: false,
        filePath: layoutFile,
        routerType: 'app',
        error: 'Could not find default export declaration',
      };
    }

    // Find the return statement
    const returnStatement = defaultExportNode.getDescendantsOfKind(SyntaxKind.ReturnStatement)[0];
    if (!returnStatement) {
      return {
        success: false,
        filePath: layoutFile,
        routerType: 'app',
        error: 'No return statement found in default export',
      };
    }

    // Get the JSX expression being returned
    const jsxExpression = returnStatement.getExpression();
    if (!jsxExpression) {
      return {
        success: false,
        filePath: layoutFile,
        routerType: 'app',
        error: 'No JSX expression found in return statement',
      };
    }

    // Wrap the JSX with a fragment that includes Script component
    const jsxText = jsxExpression.getText();
    // Inject Next.js Script component to load runtime
    // First check if Script is imported, if not add it
    const hasScriptImport = sourceFile.getImportDeclarations().some(imp => 
      imp.getModuleSpecifierValue() === 'next/script'
    );
    if (!hasScriptImport) {
      sourceFile.addImportDeclaration({
        moduleSpecifier: 'next/script',
        defaultImport: 'Script',
      });
    }
    // Use API endpoint to serve runtime script
    const apiUrl = process.env.API_URL || 'http://localhost:3001';
    const scriptComponent = `<Script src="${apiUrl}/api/mosaic-runtime.js" strategy="afterInteractive" />`;
    const newJsx = `<>${jsxText}${scriptComponent}</>`;
    returnStatement.getExpression()?.replaceWithText(newJsx);

    // Save file
    await sourceFile.save();

    return {
      success: true,
      filePath: layoutFile,
      routerType: 'app',
    };
  }

  /**
   * Inject into Pages Router (pages/_app.tsx)
   */
  private async injectIntoPagesRouter(projectPath: string): Promise<InjectionResult> {
    // Copy runtime script to public folder
    await this.copyRuntimeScript(projectPath);
    const appPath = path.join(projectPath, 'pages', '_app.tsx');
    const appPathJS = path.join(projectPath, 'pages', '_app.js');

    let appFile: string;
    let isTypeScript = true;

    try {
      await fs.access(appPath);
      appFile = appPath;
    } catch {
      try {
        await fs.access(appPathJS);
        appFile = appPathJS;
        isTypeScript = false;
      } catch {
        // Create _app file if it doesn't exist
        appFile = appPath;
        await this.createPagesRouterApp(appFile, isTypeScript);
        return {
          success: true,
          filePath: appFile,
          routerType: 'pages',
        };
      }
    }

    // Read and modify existing _app
    const project = new Project({
      tsConfigFilePath: path.join(projectPath, 'tsconfig.json'),
      skipAddingFilesFromTsConfig: true,
    });

    const sourceFile = project.addSourceFileAtPath(appFile);
    
    // Check if script tag is already injected
    const sourceText = sourceFile.getFullText();
    if (sourceText.includes('mosaic-runtime.js') || sourceText.includes('mosaic-runtime')) {
      // Already injected
      return {
        success: true,
        filePath: appFile,
        routerType: 'pages',
      };
    }

    // Find the default export function
    const defaultExport = sourceFile.getDefaultExportSymbol();
    if (!defaultExport) {
      return {
        success: false,
        filePath: appFile,
        routerType: 'pages',
        error: 'No default export found in _app file',
      };
    }

    const defaultExportNode = defaultExport.getValueDeclaration();
    if (!defaultExportNode) {
      return {
        success: false,
        filePath: appFile,
        routerType: 'pages',
        error: 'Could not find default export declaration',
      };
    }

    // Find the return statement
    const returnStatement = defaultExportNode.getDescendantsOfKind(SyntaxKind.ReturnStatement)[0];
    if (!returnStatement) {
      return {
        success: false,
        filePath: appFile,
        routerType: 'pages',
        error: 'No return statement found in default export',
      };
    }

    // Get the JSX expression being returned
    const jsxExpression = returnStatement.getExpression();
    if (!jsxExpression) {
      return {
        success: false,
        filePath: appFile,
        routerType: 'pages',
        error: 'No JSX expression found in return statement',
      };
    }

    // Wrap the JSX with a fragment that includes Script component
    const jsxText = jsxExpression.getText();
    // Inject Next.js Script component to load runtime
    // First check if Script is imported, if not add it
    const hasScriptImport = sourceFile.getImportDeclarations().some(imp => 
      imp.getModuleSpecifierValue() === 'next/script'
    );
    if (!hasScriptImport) {
      sourceFile.addImportDeclaration({
        moduleSpecifier: 'next/script',
        defaultImport: 'Script',
      });
    }
    // Use API endpoint to serve runtime script
    const apiUrl = process.env.API_URL || 'http://localhost:3001';
    const scriptComponent = `<Script src="${apiUrl}/api/mosaic-runtime.js" strategy="afterInteractive" />`;
    const newJsx = `<>${jsxText}${scriptComponent}</>`;
    returnStatement.getExpression()?.replaceWithText(newJsx);

    // Save file
    await sourceFile.save();

    return {
      success: true,
      filePath: appFile,
      routerType: 'pages',
    };
  }

  /**
   * Create a basic App Router layout file
   */
  private async createAppRouterLayout(filePath: string, isTypeScript: boolean): Promise<void> {
    const ext = isTypeScript ? 'tsx' : 'jsx';
    const content = `import Script from 'next/script';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script src="${process.env.API_URL || 'http://localhost:3001'}/api/mosaic-runtime.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
`;

    await fs.writeFile(filePath.replace(/\.(tsx|jsx)$/, `.${ext}`), content);
  }

  /**
   * Create a basic Pages Router _app file
   */
  private async createPagesRouterApp(filePath: string, isTypeScript: boolean): Promise<void> {
    const ext = isTypeScript ? 'tsx' : 'jsx';
    const content = `import type { AppProps } from 'next/app';
import Script from 'next/script';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <Component {...pageProps} />
      <Script src="/mosaic-runtime.js" strategy="afterInteractive" />
    </>
  );
}
`;

    await fs.writeFile(filePath.replace(/\.(tsx|jsx)$/, `.${ext}`), content);
  }
}

export const runtimeInjectionService = new RuntimeInjectionService();

