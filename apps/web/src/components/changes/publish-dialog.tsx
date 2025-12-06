'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '@/store/use-app-store';
import { api } from '@/lib/api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';

interface PublishDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  changedFiles: Array<{ path: string; status: string }>;
}

export function PublishDialog({ open, onOpenChange, changedFiles }: PublishDialogProps) {
  const { currentProjectId } = useAppStore();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(
    new Set(changedFiles.map(f => f.path))
  );
  const [baseBranch, setBaseBranch] = useState('main');

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!currentProjectId) return;

      // Create branch
      const branchName = `mosaic-${Date.now()}`;
      await api.post(`/api/projects/${currentProjectId}/git/branch`, { name: branchName });

      // Commit selected files
      await api.post(`/api/projects/${currentProjectId}/git/commit`, {
        message: title || 'Changes from Mosaic AI',
        files: Array.from(selectedFiles),
      });

      // Create PR
      const pr = await api.post(`/api/projects/${currentProjectId}/git/pr`, {
        title: title || 'Changes from Mosaic AI',
        body: description || 'Created via Mosaic AI',
        branch: branchName,
        base: baseBranch,
      });

      return pr;
    },
    onSuccess: (pr) => {
      queryClient.invalidateQueries({ queryKey: ['git-status', currentProjectId] });
      queryClient.invalidateQueries({ queryKey: ['change-sets', currentProjectId] });
      onOpenChange(false);
      // Show success message
      if (pr?.pr?.url) {
        window.open(pr.pr.url, '_blank');
      }
    },
  });

  const toggleFile = (filePath: string) => {
    const newSelected = new Set(selectedFiles);
    if (newSelected.has(filePath)) {
      newSelected.delete(filePath);
    } else {
      newSelected.add(filePath);
    }
    setSelectedFiles(newSelected);
  };

  const handlePublish = () => {
    if (selectedFiles.size === 0) {
      alert('Please select at least one file to publish');
      return;
    }
    if (!title.trim()) {
      alert('Please enter a PR title');
      return;
    }
    publishMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Publish Changes</DialogTitle>
          <DialogDescription>
            Create a pull request with your changes. Select files to include and provide a title and description.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">PR Title *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Update button styles and spacing"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your changes..."
              rows={4}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="base-branch">Base Branch</Label>
            <Input
              id="base-branch"
              value={baseBranch}
              onChange={(e) => setBaseBranch(e.target.value)}
              placeholder="main"
            />
          </div>

          <div className="space-y-2">
            <Label>Files to Include ({selectedFiles.size} of {changedFiles.length})</Label>
            <ScrollArea className="h-48 border rounded-md p-2">
              <div className="space-y-2">
                {changedFiles.map((file) => (
                  <div key={file.path} className="flex items-center space-x-2">
                    <Checkbox
                      id={file.path}
                      checked={selectedFiles.has(file.path)}
                      onCheckedChange={() => toggleFile(file.path)}
                    />
                    <label
                      htmlFor={file.path}
                      className="text-sm cursor-pointer flex-1"
                    >
                      {file.path}
                    </label>
                    <span className="text-xs text-muted-foreground">{file.status}</span>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>

          <div className="text-xs text-muted-foreground">
            Branch name: <code className="bg-gray-100 px-1 rounded">mosaic-{Date.now()}</code>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handlePublish}
            disabled={publishMutation.isPending || selectedFiles.size === 0 || !title.trim()}
          >
            {publishMutation.isPending ? 'Creating PR...' : 'Create Pull Request'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

