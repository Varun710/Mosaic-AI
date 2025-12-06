'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useAppStore } from '@/store/use-app-store';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { ElementOverlay } from './element-overlay';

interface CanvasProps {
  projectId: string;
  devServerUrl?: string; // Optional, will use preview proxy if not provided
  route?: string;
  zoom?: number; // Zoom level (1.0 = 100%, 0.75 = 75%, etc.)
  viewportSize?: 'desktop' | 'tablet' | 'mobile';
}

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

export function Canvas({
  projectId,
  devServerUrl,
  route = '/',
  zoom = 1.0,
  viewportSize = 'desktop',
}: CanvasProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const { selectedElementId, setSelectedElement } = useAppStore();
  const [hoveredElementId, setHoveredElementId] = useState<string | null>(null);
  const [selectionBox, setSelectionBox] = useState<ElementBounds | null>(null);
  const [elementBreadcrumbs, setElementBreadcrumbs] = useState<ElementBreadcrumb[]>([]);
  const [isSelecting, setIsSelecting] = useState(false);
  const [iframeError, setIframeError] = useState<string | null>(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [currentZoom, setCurrentZoom] = useState(zoom);
  const [currentViewportSize, setCurrentViewportSize] = useState(viewportSize);

  // Fetch element tree for current route to enable ID injection
  const { data: elementTree } = useQuery({
    queryKey: ['route-elements', projectId, route],
    queryFn: () =>
      api.get(`/api/projects/${projectId}/routes/${encodeURIComponent(route)}/elements`),
    enabled: !!projectId && !!route,
  });

  // Handle messages from iframe
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const handleMessage = (event: MessageEvent) => {
      // Security: verify origin (more lenient for preview proxy)
      // Since we're using a proxy, the origin might be our API server
      try {
        // Allow messages from localhost (dev server) or our API server
        const eventOrigin = new URL(event.origin);
        const isLocalhost =
          eventOrigin.hostname === 'localhost' || eventOrigin.hostname === '127.0.0.1';
        const isApiServer = eventOrigin.hostname.includes(window.location.hostname);

        if (!isLocalhost && !isApiServer && devServerUrl) {
          // If we have a specific devServerUrl, check against it
          try {
            const devOrigin = new URL(devServerUrl);
            if (eventOrigin.origin !== devOrigin.origin) {
              return;
            }
          } catch {
            // Invalid devServerUrl, allow through
          }
        }
      } catch {
        // Invalid origin, but allow through for preview proxy
      }

      const { type, elementId, bounds, breadcrumbs } = event.data;

      if (type === 'element-hover') {
        setHoveredElementId(elementId);
        if (bounds) {
          setSelectionBox(bounds);
        }
        if (breadcrumbs) {
          setElementBreadcrumbs(breadcrumbs);
        }
      } else if (type === 'element-select') {
        setSelectedElement(elementId);
        setIsSelecting(false);
        if (bounds) {
          setSelectionBox(bounds);
        }
        if (breadcrumbs) {
          setElementBreadcrumbs(breadcrumbs);
        }
      } else if (type === 'selection-mode-toggle') {
        setIsSelecting(event.data.enabled);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [devServerUrl, setSelectedElement, projectId]);

  // Inject element IDs and selection script into iframe
  const injectSelectionScript = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe?.contentWindow || !elementTree?.elements) return;

    // Build element ID map for quick lookup
    const elementIdMap = new Map<string, { componentName?: string; parentId?: string }>();
    const buildElementMap = (elements: any[], parentId?: string) => {
      for (const element of elements) {
        elementIdMap.set(element.elementId, {
          componentName: element.componentName,
          parentId: parentId,
        });
        if (element.children && element.children.length > 0) {
          buildElementMap(element.children, element.elementId);
        }
      }
    };
    buildElementMap(elementTree.elements);

    const script = `
      (function() {
        let hoveredElement = null;
        let selectedElement = null;
        let isSelectionMode = true;
        const elementIdMap = ${JSON.stringify(Array.from(elementIdMap.entries()))};

        // Function to find element ID by traversing DOM
        function findElementId(element) {
          // First check if element already has data-mosaic-id (preferred method)
          const existingId = element.getAttribute('data-mosaic-id');
          if (existingId) return existingId;

          // Walk up the tree to find an element with data-mosaic-id
          let current = element;
          let depth = 0;
          while (current && depth < 20) {
            const id = current.getAttribute('data-mosaic-id');
            if (id) return id;
            current = current.parentElement;
            depth++;
          }
          
          return null;
        }

        // Function to get element bounds relative to viewport
        function getElementBounds(element) {
          const rect = element.getBoundingClientRect();
          const iframeRect = window.frameElement?.getBoundingClientRect() || { left: 0, top: 0 };
          return {
            x: rect.left + window.scrollX - iframeRect.left,
            y: rect.top + window.scrollY - iframeRect.top,
            width: rect.width,
            height: rect.height,
          };
        }

        // Function to get breadcrumb path
        function getBreadcrumbs(element) {
          const breadcrumbs = [];
          let current = element;
          let depth = 0;
          
          while (current && depth < 10) {
            const elementId = findElementId(current);
            if (elementId) {
              const elementData = elementIdMap.get(elementId);
              breadcrumbs.unshift({
                elementId,
                componentName: elementData?.componentName || current.tagName.toLowerCase(),
              });
            }
            current = current.parentElement;
            depth++;
          }
          
          return breadcrumbs;
        }

        function handleMouseOver(e) {
          if (!isSelectionMode) return;
          
          e.stopPropagation();
          
          if (hoveredElement && hoveredElement !== selectedElement) {
            hoveredElement.style.outline = '';
            hoveredElement.style.outlineOffset = '';
          }
          
          hoveredElement = e.target;
          if (hoveredElement !== selectedElement) {
            hoveredElement.style.outline = '2px solid #3b82f6';
            hoveredElement.style.outlineOffset = '2px';
          }
          
          const elementId = findElementId(hoveredElement);
          if (elementId) {
            const bounds = getElementBounds(hoveredElement);
            const breadcrumbs = getBreadcrumbs(hoveredElement);
            
            window.parent.postMessage({
              type: 'element-hover',
              elementId,
              bounds,
              breadcrumbs,
            }, '*');
          }
        }

        function handleClick(e) {
          if (!isSelectionMode) return;
          
          e.preventDefault();
          e.stopPropagation();
          
          if (selectedElement) {
            selectedElement.style.outline = '';
            selectedElement.style.outlineOffset = '';
          }
          
          selectedElement = e.target;
          selectedElement.style.outline = '2px solid #2563eb';
          selectedElement.style.outlineOffset = '2px';
          selectedElement.style.outlineWidth = '2px';
          
          const elementId = findElementId(selectedElement);
          if (elementId) {
            // Set data-mosaic-id for future lookups
            selectedElement.setAttribute('data-mosaic-id', elementId);
            
            const bounds = getElementBounds(selectedElement);
            const breadcrumbs = getBreadcrumbs(selectedElement);
            
            window.parent.postMessage({
              type: 'element-select',
              elementId,
              bounds,
              breadcrumbs,
            }, '*');
          }
        }

        // Inject data-mosaic-id attributes into DOM elements
        function injectElementIds() {
          const walker = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_ELEMENT,
            null
          );
          
          let node;
          while ((node = walker.nextNode())) {
            const element = node as Element;
            // Skip if already has ID
            if (element.getAttribute('data-mosaic-id')) continue;
            
            // Try to match element (simplified - in production use better matching)
            // For now, we'll rely on click-based injection
          }
        }

        // Initialize
        document.addEventListener('mouseover', handleMouseOver, true);
        document.addEventListener('click', handleClick, true);
        
        // Inject IDs when DOM is ready
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', injectElementIds);
        } else {
          injectElementIds();
        }
        
        // Re-inject on navigation (for SPAs)
        const observer = new MutationObserver(() => {
          injectElementIds();
        });
        observer.observe(document.body, { childList: true, subtree: true });
      })();
    `;

    try {
      iframe.contentWindow.eval(script);
    } catch (e) {
      console.error('Failed to inject selection script:', e);
    }
  }, [elementTree]);

  // Inject script when iframe loads and element tree is available
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const handleLoad = () => {
      setIframeLoaded(true);
      setIframeError(null);
      // Small delay to ensure DOM is ready
      setTimeout(() => {
        injectSelectionScript();
      }, 100);
    };

    const handleError = () => {
      setIframeError('Failed to load iframe content');
      setIframeLoaded(false);
    };

    iframe.addEventListener('load', handleLoad);
    iframe.addEventListener('error', handleError);
    return () => {
      iframe.removeEventListener('load', handleLoad);
      iframe.removeEventListener('error', handleError);
    };
  }, [injectSelectionScript]);

  // Build iframe URL - use preview proxy if devServerUrl not provided
  const iframeUrl = devServerUrl ? `${devServerUrl}${route}` : `/api/preview/${projectId}${route}`;

  // Viewport size constraints
  const viewportConstraints = {
    desktop: { maxWidth: '100%', width: '100%' },
    tablet: { maxWidth: '768px', width: '768px' },
    mobile: { maxWidth: '375px', width: '375px' },
  };

  const viewportStyle = viewportConstraints[currentViewportSize];

  // Handle route changes without full reload
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || !iframeLoaded) return;

    // Only update if route actually changed
    const currentSrc = iframe.src;
    const newSrc = iframeUrl;

    if (currentSrc !== newSrc) {
      setIframeLoaded(false);
      setIframeError(null);
      iframe.src = newSrc;
    }
  }, [route, iframeUrl, iframeLoaded]);

  // Debug logging
  useEffect(() => {
    console.log('Canvas render:', {
      devServerUrl,
      route,
      iframeUrl,
      projectId,
      zoom: currentZoom,
      viewportSize: currentViewportSize,
    });
  }, [devServerUrl, route, iframeUrl, projectId, currentZoom, currentViewportSize]);

  return (
    <div className="relative w-full h-full bg-gray-100 flex flex-col">
      {/* Controls bar */}
      <div className="flex items-center justify-between p-2 bg-white border-b border-gray-200">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-600">Zoom:</span>
          <select
            value={currentZoom}
            onChange={(e) => setCurrentZoom(parseFloat(e.target.value))}
            className="text-xs border rounded px-2 py-1"
          >
            <option value="0.5">50%</option>
            <option value="0.75">75%</option>
            <option value="1.0">100%</option>
            <option value="1.25">125%</option>
            <option value="1.5">150%</option>
          </select>
          <span className="text-xs text-gray-600 ml-4">Viewport:</span>
          <select
            value={currentViewportSize}
            onChange={(e) =>
              setCurrentViewportSize(e.target.value as 'desktop' | 'tablet' | 'mobile')
            }
            className="text-xs border rounded px-2 py-1"
          >
            <option value="desktop">Desktop</option>
            <option value="tablet">Tablet</option>
            <option value="mobile">Mobile</option>
          </select>
        </div>
        {elementBreadcrumbs.length > 0 && (
          <div className="flex items-center gap-1 text-xs">
            {elementBreadcrumbs.map((crumb, index) => (
              <span key={crumb.elementId} className="flex items-center gap-1">
                {index > 0 && <span className="text-gray-400">/</span>}
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded',
                    index === elementBreadcrumbs.length - 1
                      ? 'bg-blue-100 text-blue-700 font-medium'
                      : 'text-gray-600 hover:bg-gray-100 cursor-pointer'
                  )}
                >
                  {crumb.componentName || 'Element'}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Canvas container with zoom and viewport constraints */}
      <div
        className="relative flex-1 overflow-auto bg-gray-200 flex items-start justify-center"
        style={{
          transform: `scale(${currentZoom})`,
          transformOrigin: 'top center',
        }}
      >
        <div className="relative bg-white shadow-lg" style={viewportStyle}>
          {iframeError ? (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
              <div className="text-center p-4">
                <p className="text-red-600 mb-2">Failed to load dev server</p>
                <p className="text-sm text-gray-600 mb-2">URL: {iframeUrl}</p>
                <p className="text-xs text-gray-500">
                  Make sure the dev server is running and accessible at this URL.
                </p>
              </div>
            </div>
          ) : (
            <iframe
              ref={iframeRef}
              src={iframeUrl}
              className="w-full border-0"
              style={{ height: '100vh', minHeight: '600px' }}
              sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
              onError={() => setIframeError('Iframe failed to load')}
            />
          )}

          {!iframeLoaded && !iframeError && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
              <div className="text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mx-auto mb-2"></div>
                <p className="text-sm text-gray-600">Loading {route}...</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Element selection overlay */}
      <ElementOverlay
        bounds={selectionBox}
        isSelected={!!selectedElementId}
        isHovered={!!hoveredElementId && !selectedElementId}
        breadcrumbs={elementBreadcrumbs}
        onBreadcrumbClick={(elementId) => {
          setSelectedElement(elementId);
        }}
      />
    </div>
  );
}
