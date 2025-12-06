'use client';

import { useQuery } from '@tanstack/react-query';
import { useAppStore } from '@/store/use-app-store';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { PublishDialog } from './publish-dialog';

export function ChangesPanel() {
  const { currentProjectId } = useAppStore();
  const [isPublishDialogOpen, setIsPublishDialogOpen] = useState(false);

  const { data: gitStatus, refetch } = useQuery({
    queryKey: ['git-status', currentProjectId],
    queryFn: () => {
      if (!currentProjectId) return null;
      return api.get(`/api/projects/${currentProjectId}/git/status`);
    },
    enabled: !!currentProjectId,
  });

  const { data: diffs } = useQuery({
    queryKey: ['git-diff', currentProjectId],
    queryFn: async () => {
      if (!currentProjectId) return null;
      const status = await api.get(`/api/projects/${currentProjectId}/git/status`);
      const diffPromises = status.files.map((file: any) =>
        api.get(`/api/projects/${currentProjectId}/git/diff?file=${file.path}`).then((response: any) => {
          // Handle both string and object responses
          const diffText = typeof response === 'string' ? response : (response?.diff || '');
          return {
          file: file.path,
            diff: diffText,
          };
        })
      );
      return Promise.all(diffPromises);
    },
    enabled: !!currentProjectId && !!gitStatus?.files?.length,
  });

  const handleDiscard = async (filePath: string) => {
    if (!currentProjectId) return;
    // TODO: Implement discard functionality
    await refetch();
  };


  const changedFiles = gitStatus?.files || [];
  const hasChanges = changedFiles.length > 0;

  return (
    <div className="w-96 border-r bg-white overflow-y-auto">
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Changes</h2>
          <span className="text-sm text-muted-foreground">
            {changedFiles.length} {changedFiles.length === 1 ? 'file' : 'files'}
          </span>
        </div>

        {!hasChanges ? (
          <p className="text-sm text-muted-foreground">No changes</p>
        ) : (
          <>
            <div className="space-y-2">
              {changedFiles.map((file: any) => (
                <Card key={file.path}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">{file.path}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {diffs?.find((d: any) => d.file === file.path) && (
                      <div className="text-xs font-mono bg-gray-50 p-2 rounded mb-2 overflow-x-auto">
                        <pre>
                          {typeof diffs.find((d: any) => d.file === file.path)?.diff === 'string' 
                            ? diffs.find((d: any) => d.file === file.path)?.diff 
                            : 'No diff'}
                        </pre>
                      </div>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => handleDiscard(file.path)}
                    >
                      Discard
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Button className="w-full" onClick={() => setIsPublishDialogOpen(true)}>
              Publish Changes
            </Button>
          </>
        )}
      </div>

      <PublishDialog
        open={isPublishDialogOpen}
        onOpenChange={setIsPublishDialogOpen}
        changedFiles={changedFiles}
      />
    </div>
  );
}

