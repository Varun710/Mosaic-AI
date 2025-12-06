import { db, tasks, generateId } from '../db/drizzle.js';
import { eq } from 'drizzle-orm';
import { llmClient } from './llm-client.js';
import { astService } from './ast-service.js';
import { logger } from '../lib/logger.js';

interface StyleEditResult {
  success: boolean;
  patch?: string;
  error?: string;
}

interface ExplainResult {
  explanation: string;
}

export class AIAgentService {
  async styleEdit(
    projectId: string,
    elementId: string,
    intent: string,
    userId: string
  ): Promise<StyleEditResult> {
    try {
      // Create task
      const taskId = generateId();
      const [task] = await db.insert(tasks).values({
        id: taskId,
        projectId,
        userId,
        type: 'STYLE_EDIT',
        status: 'IN_PROGRESS',
        input: { elementId, intent },
      }).returning();

      // Get element context from AST service
      const elementContext = await astService.getElementContext(projectId, elementId);
      if (!elementContext) {
        throw new Error('Element not found');
      }

      // Construct prompt
      const prompt = this.buildStyleEditPrompt(elementContext, intent);
      
      // Validate prompt is not empty
      if (!prompt || prompt.trim().length === 0) {
        throw new Error('Invalid prompt');
      }

      // Call LLM
      const response = await llmClient.chatCompletion([
        {
          role: 'system',
          content: `You are an expert React/Next.js developer specializing in Tailwind CSS. 
          Your task is to modify JSX elements by updating their className attributes with Tailwind classes.
          Always return valid JSON with the structure: { "changes": { "addClasses": [], "removeClasses": [], "replaceClasses": {} } }
          Never add new dependencies or modify code structure beyond className changes.`,
        },
        {
          role: 'user',
          content: prompt,
        },
      ]);

      // Parse response
      const changes = this.parseLLMResponse(response);

      // Apply changes via AST service
      const result = await astService.applyStyleEdit(projectId, elementId, changes);

      // Update task
      await db.update(tasks)
        .set({
          status: 'COMPLETED',
          output: result,
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(tasks.id, task.id));

      return {
        success: true,
        patch: result.patch,
      };
    } catch (error) {
      logger.error('AI style edit failed:', error);

      // Update task with error
      if (error instanceof Error && 'task' in error) {
        await db.update(tasks)
          .set({
            status: 'FAILED',
            error: error.message,
            updatedAt: new Date(),
          })
          .where(eq(tasks.id, (error as any).task.id));
      }

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async explain(projectId: string, elementId: string, userId: string): Promise<ExplainResult> {
    try {
      // Create task
      const taskId = generateId();
      const [task] = await db.insert(tasks).values({
        id: taskId,
        projectId,
        userId,
        type: 'EXPLAIN',
        status: 'IN_PROGRESS',
        input: { elementId },
      }).returning();

      // Get element context
      const elementContext = await astService.getElementContext(projectId, elementId);
      if (!elementContext) {
        throw new Error('Element not found');
      }

      // Construct prompt
      const prompt = `Explain this React/JSX component:
      
File: ${elementContext.filePath}
Line: ${elementContext.line}
Code:
\`\`\`tsx
${elementContext.code}
\`\`\`

Provide a clear explanation of what this component does, its styling (Tailwind classes), and its purpose in the UI.`;

      // Call LLM
      const explanation = await llmClient.chatCompletion([
        {
          role: 'system',
          content: 'You are a helpful assistant that explains React/Next.js components clearly.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ]);

      // Update task
      await db.update(tasks)
        .set({
          status: 'COMPLETED',
          output: { explanation },
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(tasks.id, task.id));

      return { explanation };
    } catch (error) {
      logger.error('AI explain failed:', error);
      throw error;
    }
  }

  private buildStyleEditPrompt(elementContext: any, intent: string): string {
    return `Modify the following JSX element based on the user's intent.

Current element:
File: ${elementContext.filePath}
Line: ${elementContext.line}
Current className: ${elementContext.className || 'none'}
Code:
\`\`\`tsx
${elementContext.code}
\`\`\`

User intent: "${intent}"

Return JSON with className changes. Use Tailwind CSS classes only. Example:
{
  "changes": {
    "addClasses": ["font-bold", "text-blue-500"],
    "removeClasses": ["font-medium"],
    "replaceClasses": {}
  }
}`;
  }

  private parseLLMResponse(response: string): any {
    try {
      // Try to extract JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      throw new Error('No JSON found in response');
    } catch (error) {
      logger.error('Failed to parse LLM response:', error);
      throw new Error('Invalid response format from AI');
    }
  }
}

export const aiAgentService = new AIAgentService();

