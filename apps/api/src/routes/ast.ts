import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { astService } from '../services/ast-service.js';

export async function astRoutes(fastify: FastifyInstance) {
  // Get element metadata
  fastify.get('/ast/element/:projectId/:elementId', async (request: FastifyRequest, reply: FastifyReply) => {
    const { projectId, elementId } = request.params as { projectId: string; elementId: string };

    try {
      const elementContext = await astService.getElementContext(projectId, elementId);
      
      if (!elementContext) {
        return reply.status(404).send({ error: 'Element not found' });
      }

      // Parse className to extract style information
      const className = elementContext.className || '';
      const classes = className.split(/\s+/).filter(Boolean);

      // Extract Tailwind classes and map to style values
      const styleInfo: Record<string, any> = {
        filePath: elementContext.filePath,
        line: elementContext.line,
        column: elementContext.column,
        className,
      };

      // Parse typography classes
      const fontWeightMatch = classes.find(c => c.startsWith('font-'));
      if (fontWeightMatch) {
        styleInfo.fontWeight = fontWeightMatch.replace('font-', '');
      }

      const fontSizeMatch = classes.find(c => c.startsWith('text-'));
      if (fontSizeMatch) {
        styleInfo.fontSize = fontSizeMatch.replace('text-', '');
      }

      const textColorMatch = classes.find(c => c.startsWith('text-') && !c.startsWith('text-'));
      if (textColorMatch && !fontSizeMatch) {
        styleInfo.textColor = textColorMatch;
      }

      // Parse color classes
      const bgColorMatch = classes.find(c => c.startsWith('bg-'));
      if (bgColorMatch) {
        styleInfo.backgroundColor = bgColorMatch;
      }

      // Parse spacing classes
      const paddingMatch = classes.find(c => c.startsWith('p-') || c.startsWith('px-') || c.startsWith('py-'));
      if (paddingMatch) {
        styleInfo.padding = paddingMatch;
      }

      const marginMatch = classes.find(c => c.startsWith('m-') || c.startsWith('mx-') || c.startsWith('my-'));
      if (marginMatch) {
        styleInfo.margin = marginMatch;
      }

      // Parse layout classes
      const displayMatch = classes.find(c => ['flex', 'grid', 'block', 'inline', 'inline-block'].includes(c));
      if (displayMatch) {
        styleInfo.display = displayMatch;
      }

      const flexDirectionMatch = classes.find(c => c.startsWith('flex-'));
      if (flexDirectionMatch === 'flex-col') {
        styleInfo.flexDirection = 'col';
      } else if (flexDirectionMatch === 'flex-row') {
        styleInfo.flexDirection = 'row';
      }

      const gapMatch = classes.find(c => c.startsWith('gap-'));
      if (gapMatch) {
        styleInfo.gap = gapMatch;
      }

      const justifyMatch = classes.find(c => c.startsWith('justify-'));
      if (justifyMatch) {
        styleInfo.justifyContent = justifyMatch.replace('justify-', '');
      }

      const alignMatch = classes.find(c => c.startsWith('items-'));
      if (alignMatch) {
        styleInfo.alignItems = alignMatch.replace('items-', '');
      }

      // Parse appearance classes
      const roundedMatch = classes.find(c => c.startsWith('rounded'));
      if (roundedMatch) {
        styleInfo.borderRadius = roundedMatch;
      }

      const shadowMatch = classes.find(c => c.startsWith('shadow'));
      if (shadowMatch) {
        styleInfo.boxShadow = shadowMatch;
      }

      return reply.status(200).send(styleInfo);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to get element metadata',
      });
    }
  });

  // Apply style edit
  fastify.post('/ast/style-edit', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as {
      projectId: string;
      elementId: string;
      changes: Record<string, unknown>;
    };

    try {
      const result = await astService.applyStyleEdit(body.projectId, body.elementId, body.changes);
      return reply.status(200).send(result);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to apply style edit',
      });
    }
  });

  // Move element
  fastify.post('/ast/move-element', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as {
      projectId: string;
      elementId: string;
      targetIndex?: number;
      targetParentId?: string;
    };

    try {
      const result = await astService.moveElement(
        body.projectId,
        body.elementId,
        body.targetIndex,
        body.targetParentId
      );
      return reply.status(200).send(result);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to move element',
      });
    }
  });

  // Layout edit
  fastify.post('/ast/layout-edit', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as {
      projectId: string;
      elementId: string;
      layoutChanges: Record<string, unknown>;
    };

    try {
      const result = await astService.applyLayoutEdit(
        body.projectId,
        body.elementId,
        body.layoutChanges
      );
      return reply.status(200).send(result);
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        error: error instanceof Error ? error.message : 'Failed to apply layout edit',
      });
    }
  });
}

