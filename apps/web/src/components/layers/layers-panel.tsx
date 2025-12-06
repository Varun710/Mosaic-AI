'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '@/store/use-app-store';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { ChevronRight, ChevronDown, Search } from 'lucide-react';
import { useState, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DragHandler, DropZone } from '@/components/canvas/drag-handler';

interface ElementNode {
  elementId: string;
  componentName?: string;
  filePath: string;
  children?: ElementNode[];
}

interface LayersPanelProps {
  route?: string;
}

export function LayersPanel({ route = '/' }: LayersPanelProps) {
  const { currentProjectId, selectedElementId, setSelectedElement } = useAppStore();
  const queryClient = useQueryClient();
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');

  const moveElementMutation = useMutation({
    mutationFn: async ({ elementId, targetIndex }: { elementId: string; targetIndex: number }) => {
      if (!currentProjectId) return;
      return api.post('/api/ast/move-element', {
        projectId: currentProjectId,
        elementId,
        targetIndex,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['route-elements', currentProjectId, route] });
      queryClient.invalidateQueries({ queryKey: ['git-status', currentProjectId] });
    },
  });

  const handleDrop = useCallback((data: { elementId: string; targetIndex: number }) => {
    moveElementMutation.mutate(data);
  }, [moveElementMutation]);

  const { data: elementTree, error: elementTreeError } = useQuery({
    queryKey: ['route-elements', currentProjectId, route],
    queryFn: () => {
      if (!currentProjectId) return null;
      return api
        .get(`/api/projects/${currentProjectId}/routes/${encodeURIComponent(route)}/elements`)
        .then((res: any) => {
          // Ensure we always return an array
          if (Array.isArray(res?.elements)) {
            return res.elements;
          }
          return [];
        })
        .catch((error) => {
          // On error, return empty array instead of throwing
          console.warn('Failed to fetch elements, returning empty array:', error);
          return [];
        });
    },
    enabled: !!currentProjectId && !!route,
    retry: false, // Don't retry on error, just show empty state
  });

  const toggleExpanded = (elementId: string) => {
    const newExpanded = new Set(expandedNodes);
    if (newExpanded.has(elementId)) {
      newExpanded.delete(elementId);
    } else {
      newExpanded.add(elementId);
    }
    setExpandedNodes(newExpanded);
  };

  const handleElementClick = (elementId: string) => {
    setSelectedElement(elementId);
  };

  // Filter elements based on search query
  const filterElements = (elements: ElementNode[]): ElementNode[] => {
    if (!searchQuery.trim()) return elements;

    const query = searchQuery.toLowerCase();
    const filtered: ElementNode[] = [];

    for (const element of elements) {
      const matchesSearch =
        element.componentName?.toLowerCase().includes(query) ||
        element.elementId.toLowerCase().includes(query) ||
        element.filePath.toLowerCase().includes(query);

      const filteredChildren = element.children
        ? filterElements(element.children)
        : undefined;

      if (matchesSearch || (filteredChildren && filteredChildren.length > 0)) {
        filtered.push({
          ...element,
          children: filteredChildren,
        });
      }
    }

    return filtered;
  };

  const renderElementNode = (element: ElementNode, depth: number = 0, elementIndex: number = 0): JSX.Element => {
    const isExpanded = expandedNodes.has(element.elementId);
    const hasChildren = element.children && element.children.length > 0;
    const isSelected = selectedElementId === element.elementId;

    return (
      <DropZone
        key={element.elementId}
        onDrop={handleDrop}
        className="rounded-sm"
      >
        <div
          className={cn(
            'flex items-center gap-1 px-2 py-1.5 cursor-pointer hover:bg-gray-100 rounded-sm group',
            isSelected && 'bg-blue-50 border-l-2 border-blue-600'
          )}
          style={{ paddingLeft: `${8 + depth * 16}px` }}
          onClick={() => handleElementClick(element.elementId)}
        >
          <DragHandler elementId={element.elementId} index={elementIndex} />
          {hasChildren ? (
            <button
              className="p-0.5 hover:bg-gray-200 rounded"
              onClick={(e) => {
                e.stopPropagation();
                toggleExpanded(element.elementId);
              }}
            >
              {isExpanded ? (
                <ChevronDown className="w-3 h-3 text-gray-500" />
              ) : (
                <ChevronRight className="w-3 h-3 text-gray-500" />
              )}
            </button>
          ) : (
            <div className="w-4" />
          )}
          <div className="flex-1 min-w-0">
            <div
              className={cn(
                'text-sm font-medium truncate',
                isSelected ? 'text-blue-700' : 'text-gray-900'
              )}
            >
              {element.componentName || 'Element'}
            </div>
            <div className="text-xs text-gray-500 truncate">
              {element.elementId.substring(0, 16)}...
            </div>
          </div>
        </div>
        {hasChildren && isExpanded && (
          <div>
            {element.children!.map((child, idx) => renderElementNode(child, depth + 1, idx))}
          </div>
        )}
      </DropZone>
    );
  };

  // Ensure elementTree is always an array
  const safeElementTree = Array.isArray(elementTree) ? elementTree : [];
  const filteredElements = filterElements(safeElementTree);

  return (
    <div className="w-64 border-r bg-white flex flex-col h-full">
      <div className="p-3 border-b">
        <h2 className="text-sm font-semibold mb-2">Layers</h2>
        <div className="relative">
          <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            type="text"
            placeholder="Search elements..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-1">
          {filteredElements.length === 0 ? (
            <div className="p-4 text-center text-sm text-gray-500">
              {searchQuery ? 'No elements found' : 'No elements available'}
            </div>
          ) : (
            filteredElements.map((element, idx) => renderElementNode(element, 0, idx))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

