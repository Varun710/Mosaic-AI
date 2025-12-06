'use client';

import { useEffect, useRef } from 'react';

interface ElementBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ElementBreadcrumb {
  elementId: string;
  componentName?: string;
}

interface MosaicMessage {
  type: 'element-hover' | 'element-select' | 'element-drag-start' | 'element-drag-over' | 'element-drop';
  elementId: string;
  bounds: ElementBounds;
  breadcrumbs?: ElementBreadcrumb[];
  targetElementId?: string;
}

/**
 * Mosaic Runtime Component
 * 
 * This component runs inside the user's Next.js app (injected via _app.tsx or root layout)
 * It enables element selection and communication with the Mosaic editor via postMessage
 */
export function MosaicRuntime() {
  const isActiveRef = useRef(false);

  useEffect(() => {
    // Only activate if running inside an iframe
    if (typeof window === 'undefined' || window.parent === window) {
      return;
    }

    // Prevent multiple initializations
    if (isActiveRef.current) {
      return;
    }
    isActiveRef.current = true;

    let hoveredElement: Element | null = null;
    let selectedElement: Element | null = null;
    let isDragging = false;
    let dragStartElement: Element | null = null;

    /**
     * Find element ID by traversing DOM tree
     */
    function findElementId(element: Element | null): string | null {
      if (!element) return null;

      // First check if element has data-mosaic-id
      const existingId = element.getAttribute('data-mosaic-id');
      if (existingId) return existingId;

      // Walk up the tree to find an element with data-mosaic-id
      let current: Element | null = element;
      let depth = 0;
      while (current && depth < 20) {
        const id = current.getAttribute('data-mosaic-id');
        if (id) return id;
        current = current.parentElement;
        depth++;
      }

      return null;
    }

    /**
     * Get element bounds relative to viewport
     */
    function getElementBounds(element: Element): ElementBounds {
      const rect = element.getBoundingClientRect();
      return {
        x: rect.left + window.scrollX,
        y: rect.top + window.scrollY,
        width: rect.width,
        height: rect.height,
      };
    }

    /**
     * Get breadcrumb path for an element
     */
    function getBreadcrumbs(element: Element): ElementBreadcrumb[] {
      const breadcrumbs: ElementBreadcrumb[] = [];
      let current: Element | null = element;
      let depth = 0;

      while (current && depth < 20) {
        const elementId = findElementId(current);
        if (elementId) {
          const tagName = current.tagName.toLowerCase();
          breadcrumbs.unshift({
            elementId,
            componentName: tagName,
          });
        }
        current = current.parentElement;
        depth++;
      }

      return breadcrumbs;
    }

    /**
     * Send message to parent window
     */
    function sendMessage(message: MosaicMessage) {
      try {
        window.parent.postMessage(message, '*');
      } catch (error) {
        console.error('Failed to send message to parent:', error);
      }
    }

    /**
     * Handle mouse over event
     */
    function handleMouseOver(e: MouseEvent) {
      const target = e.target as Element;
      if (!target) return;

      // Remove previous hover outline
      if (hoveredElement && hoveredElement !== selectedElement) {
        (hoveredElement as HTMLElement).style.outline = '';
        (hoveredElement as HTMLElement).style.outlineOffset = '';
      }

      hoveredElement = target;
      const elementId = findElementId(target);

      if (elementId && hoveredElement !== selectedElement) {
        // Add hover outline
        (hoveredElement as HTMLElement).style.outline = '2px solid #3b82f6';
        (hoveredElement as HTMLElement).style.outlineOffset = '2px';

        const bounds = getElementBounds(target);
        const breadcrumbs = getBreadcrumbs(target);

        sendMessage({
          type: 'element-hover',
          elementId,
          bounds,
          breadcrumbs,
        });
      }
    }

    /**
     * Handle click event
     */
    function handleClick(e: MouseEvent) {
      const target = e.target as Element;
      if (!target) return;

      // Remove previous selection outline
      if (selectedElement) {
        (selectedElement as HTMLElement).style.outline = '';
        (selectedElement as HTMLElement).style.outlineOffset = '';
      }

      selectedElement = target;
      const elementId = findElementId(target);

      if (elementId) {
        // Add selection outline
        (selectedElement as HTMLElement).style.outline = '2px solid #2563eb';
        (selectedElement as HTMLElement).style.outlineOffset = '2px';
        (selectedElement as HTMLElement).style.outlineWidth = '2px';

        const bounds = getElementBounds(target);
        const breadcrumbs = getBreadcrumbs(target);

        sendMessage({
          type: 'element-select',
          elementId,
          bounds,
          breadcrumbs,
        });
      }
    }

    /**
     * Handle drag start
     */
    function handleDragStart(e: DragEvent) {
      const target = e.target as Element;
      if (!target) return;

      const elementId = findElementId(target);
      if (elementId) {
        isDragging = true;
        dragStartElement = target;
        e.dataTransfer?.setData('text/plain', elementId);
        e.dataTransfer!.effectAllowed = 'move';

        sendMessage({
          type: 'element-drag-start',
          elementId,
          bounds: getElementBounds(target),
        });
      }
    }

    /**
     * Handle drag over
     */
    function handleDragOver(e: DragEvent) {
      if (!isDragging) return;

      e.preventDefault();
      e.dataTransfer!.dropEffect = 'move';

      const target = e.target as Element;
      if (!target) return;

      const targetElementId = findElementId(target);
      if (targetElementId && target !== dragStartElement) {
        sendMessage({
          type: 'element-drag-over',
          elementId: dragStartElement ? findElementId(dragStartElement) || '' : '',
          bounds: getElementBounds(target),
          targetElementId,
        });
      }
    }

    /**
     * Handle drop
     */
    function handleDrop(e: DragEvent) {
      if (!isDragging) return;

      e.preventDefault();
      isDragging = false;

      const target = e.target as Element;
      if (!target) return;

      const targetElementId = findElementId(target);
      const sourceElementId = dragStartElement ? findElementId(dragStartElement) : null;

      if (sourceElementId && targetElementId && target !== dragStartElement) {
        sendMessage({
          type: 'element-drop',
          elementId: sourceElementId,
          bounds: getElementBounds(target),
          targetElementId,
        });
      }

      dragStartElement = null;
    }

    // Attach event listeners
    document.addEventListener('mouseover', handleMouseOver, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('dragstart', handleDragStart, true);
    document.addEventListener('dragover', handleDragOver, true);
    document.addEventListener('drop', handleDrop, true);

    // Cleanup
    return () => {
      document.removeEventListener('mouseover', handleMouseOver, true);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      document.removeEventListener('dragover', handleDragOver, true);
      document.removeEventListener('drop', handleDrop, true);
      isActiveRef.current = false;
    };
  }, []);

  // This component doesn't render anything
  return null;
}

