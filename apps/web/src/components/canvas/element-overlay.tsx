'use client';

import { cn } from '@/lib/utils';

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

interface ElementOverlayProps {
  bounds: ElementBounds | null;
  isSelected: boolean;
  isHovered: boolean;
  breadcrumbs?: ElementBreadcrumb[];
  onBreadcrumbClick?: (elementId: string) => void;
}

/**
 * Element Selection Overlay Component
 * 
 * Renders bounding boxes and visual indicators for selected/hovered elements
 */
export function ElementOverlay({
  bounds,
  isSelected,
  isHovered,
  breadcrumbs = [],
  onBreadcrumbClick,
}: ElementOverlayProps) {
  if (!bounds) {
    return null;
  }

  return (
    <>
      {/* Bounding box overlay */}
      <div
        className={cn(
          'absolute border-2 pointer-events-none z-10 transition-all',
          isSelected 
            ? 'border-blue-600 bg-blue-50/10' 
            : isHovered 
            ? 'border-blue-400 bg-blue-50/5' 
            : 'border-gray-300 bg-gray-50/5'
        )}
        style={{
          left: `${bounds.x}px`,
          top: `${bounds.y}px`,
          width: `${bounds.width}px`,
          height: `${bounds.height}px`,
        }}
      />

      {/* Resize handles (only for selected elements) */}
      {isSelected && (
        <>
          {/* Corner handles */}
          {[
            { x: 0, y: 0, cursor: 'nw-resize' },
            { x: bounds.width, y: 0, cursor: 'ne-resize' },
            { x: 0, y: bounds.height, cursor: 'sw-resize' },
            { x: bounds.width, y: bounds.height, cursor: 'se-resize' },
          ].map((handle, index) => (
            <div
              key={`corner-${index}`}
              className="absolute w-2 h-2 bg-blue-600 border border-white rounded-sm pointer-events-none z-10"
              style={{
                left: `${bounds.x + handle.x - 4}px`,
                top: `${bounds.y + handle.y - 4}px`,
              }}
            />
          ))}

          {/* Edge handles */}
          {[
            { x: bounds.width / 2, y: 0, cursor: 'n-resize' }, // Top
            { x: bounds.width / 2, y: bounds.height, cursor: 's-resize' }, // Bottom
            { x: 0, y: bounds.height / 2, cursor: 'w-resize' }, // Left
            { x: bounds.width, y: bounds.height / 2, cursor: 'e-resize' }, // Right
          ].map((handle, index) => (
            <div
              key={`edge-${index}`}
              className="absolute w-1 h-1 bg-blue-600 border border-white rounded-sm pointer-events-none z-10"
              style={{
                left: `${bounds.x + handle.x - 2}px`,
                top: `${bounds.y + handle.y - 2}px`,
              }}
            />
          ))}
        </>
      )}

      {/* Element info label (top-left corner) */}
      {(isSelected || isHovered) && bounds.width > 50 && bounds.height > 30 && (
        <div
          className={cn(
            'absolute z-20 px-2 py-1 text-xs font-medium rounded shadow-sm pointer-events-none',
            isSelected 
              ? 'bg-blue-600 text-white' 
              : 'bg-blue-400 text-white'
          )}
          style={{
            left: `${bounds.x}px`,
            top: `${bounds.y - 24}px`,
            maxWidth: `${Math.min(bounds.width, 200)}px`,
          }}
        >
          {breadcrumbs.length > 0 
            ? breadcrumbs[breadcrumbs.length - 1].componentName || 'Element'
            : 'Element'}
        </div>
      )}

      {/* Breadcrumb trail (if provided) */}
      {breadcrumbs.length > 0 && (
        <div className="absolute top-2 left-2 z-30 bg-white/90 backdrop-blur-sm rounded-md px-2 py-1 shadow-sm border border-gray-200 pointer-events-auto">
          <div className="flex items-center gap-1 text-xs">
            {breadcrumbs.map((crumb, index) => (
              <span key={crumb.elementId} className="flex items-center gap-1">
                {index > 0 && <span className="text-gray-400">/</span>}
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded cursor-pointer transition-colors',
                    index === breadcrumbs.length - 1
                      ? 'bg-blue-100 text-blue-700 font-medium'
                      : 'text-gray-600 hover:bg-gray-100'
                  )}
                  onClick={() => onBreadcrumbClick?.(crumb.elementId)}
                >
                  {crumb.componentName || 'Element'}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

