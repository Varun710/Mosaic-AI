'use client';

import { useQuery } from '@tanstack/react-query';
import { useAppStore } from '@/store/use-app-store';
import { api } from '@/lib/api';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useState, useEffect } from 'react';

interface RouteSelectorProps {
  projectId: string;
  value?: string;
  onValueChange?: (route: string) => void;
}

export function RouteSelector({ projectId, value, onValueChange }: RouteSelectorProps) {
  const [selectedRoute, setSelectedRoute] = useState(value || '/');

  const { data: routes } = useQuery({
    queryKey: ['routes', projectId],
    queryFn: () => {
      if (!projectId) return null;
      return api
        .get(`/api/projects/${projectId}/routes`)
        .then((res: any) => {
          // Ensure we always return an array
          if (Array.isArray(res?.routes)) {
            return res.routes;
          }
          return [];
        })
        .catch((error) => {
          // On error, return empty array instead of throwing
          console.warn('Failed to fetch routes, returning empty array:', error);
          return [];
        });
    },
    enabled: !!projectId,
    retry: false, // Don't retry on error, just show empty state
  });

  useEffect(() => {
    if (value !== undefined) {
      setSelectedRoute(value);
    }
  }, [value]);

  const handleValueChange = (newRoute: string) => {
    setSelectedRoute(newRoute);
    onValueChange?.(newRoute);
  };

  if (!routes || routes.length === 0) {
    return (
      <div className="text-sm text-muted-foreground">
        No routes available
      </div>
    );
  }

  return (
    <Select value={selectedRoute} onValueChange={handleValueChange}>
      <SelectTrigger className="w-[200px]">
        <SelectValue placeholder="Select route" />
      </SelectTrigger>
      <SelectContent>
        {routes.map((route: any) => (
          <SelectItem key={route.path} value={route.path}>
            {route.name} ({route.path})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

