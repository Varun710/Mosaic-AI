'use client';

import { useCallback, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '@/store/use-app-store';
import { api } from '@/lib/api';
import { GripVertical } from 'lucide-react';

interface DragHandlerProps {
  elementId: string;
  parentId?: string;
  index?: number;
}

export function DragHandler({ elementId, parentId, index }: DragHandlerProps) {
  const { currentProjectId } = useAppStore();
  const queryClient = useQueryClient();
  const [isDragging, setIsDragging] = useState(false);

  const moveElementMutation = useMutation({
    mutationFn: async ({ targetIndex, targetParentId }: { targetIndex?: number; targetParentId?: string }) => {
      if (!currentProjectId) return;
      return api.post('/api/ast/move-element', {
        projectId: currentProjectId,
        elementId,
        targetIndex,
        targetParentId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['route-elements', currentProjectId] });
      queryClient.invalidateQueries({ queryKey: ['git-status', currentProjectId] });
    },
  });

  const handleDragStart = useCallback((e: React.DragEvent) => {
    setIsDragging(true);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', elementId);
    e.dataTransfer.setData('application/json', JSON.stringify({ elementId, parentId, index }));
  }, [elementId, parentId, index]);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      className={`
        cursor-move opacity-0 group-hover:opacity-100 transition-opacity
        ${isDragging ? 'opacity-100' : ''}
      `}
      title="Drag to reorder"
    >
      <GripVertical className="w-4 h-4 text-gray-400" />
    </div>
  );
}

// Drop zone component for layers panel
export function DropZone({
  onDrop,
  children,
  className = '',
}: {
  onDrop: (data: { elementId: string; targetIndex: number }) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const [isOver, setIsOver] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsOver(false);

    try {
      const data = JSON.parse(e.dataTransfer.getData('application/json'));
      const targetIndex = Array.from(e.currentTarget.parentElement?.children || []).indexOf(e.currentTarget as Element);
      onDrop({ elementId: data.elementId, targetIndex });
    } catch (error) {
      console.error('Failed to handle drop:', error);
    }
  }, [onDrop]);

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`
        ${className}
        ${isOver ? 'bg-blue-50 border-blue-200' : ''}
        transition-colors
      `}
    >
      {children}
    </div>
  );
}

