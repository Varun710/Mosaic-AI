'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '@/store/use-app-store';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useState, useEffect } from 'react';
import { Sparkles, RotateCcw } from 'lucide-react';
import { Slider } from '@/components/ui/slider';

interface StyleValues {
  // Typography
  fontFamily?: string;
  fontWeight?: string;
  fontSize?: string;
  lineHeight?: string;
  letterSpacing?: string;
  textAlign?: string;
  textDecoration?: string;
  
  // Color
  textColor?: string;
  backgroundColor?: string;
  
  // Spacing
  padding?: string;
  margin?: string;
  
  // Layout
  display?: string;
  flexDirection?: string;
  gap?: string;
  justifyContent?: string;
  alignItems?: string;
  flexWrap?: string;
  
  // Appearance
  borderRadius?: string;
  borderWidth?: string;
  boxShadow?: string;
  opacity?: number;
  
  // Content
  textContent?: string;
}

export function InspectorPanel() {
  const { selectedElementId, currentProjectId } = useAppStore();
  const queryClient = useQueryClient();
  const [styleValues, setStyleValues] = useState<StyleValues>({});
  const [hasChanges, setHasChanges] = useState(false);

  const { data: elementData } = useQuery({
    queryKey: ['element', currentProjectId, selectedElementId],
    queryFn: () => {
      if (!currentProjectId || !selectedElementId) return null;
      return api.get(`/api/ast/element/${currentProjectId}/${selectedElementId}`);
    },
    enabled: !!currentProjectId && !!selectedElementId,
  });

  // Initialize style values from element data
  useEffect(() => {
    if (elementData) {
      setStyleValues({
        fontFamily: elementData.fontFamily || 'Inter',
        fontWeight: elementData.fontWeight || 'normal',
        fontSize: elementData.fontSize || '16px',
        lineHeight: elementData.lineHeight || '1.5',
        letterSpacing: elementData.letterSpacing || '0',
        textAlign: elementData.textAlign || 'left',
        textColor: elementData.textColor || '#000000',
        backgroundColor: elementData.backgroundColor || '#ffffff',
        padding: elementData.padding || '',
        margin: elementData.margin || '',
        display: elementData.display || 'block',
        flexDirection: elementData.flexDirection || 'row',
        gap: elementData.gap || '',
        justifyContent: elementData.justifyContent || 'start',
        alignItems: elementData.alignItems || 'start',
        borderRadius: elementData.borderRadius || '0',
        opacity: elementData.opacity ?? 1,
        textContent: elementData.textContent || '',
      });
      setHasChanges(false);
    }
  }, [elementData]);

  const updateStyleValue = (key: keyof StyleValues, value: any) => {
    setStyleValues(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const applyStyleMutation = useMutation({
    mutationFn: async (changes: Record<string, any>) => {
      if (!currentProjectId || !selectedElementId) return;
      return api.post('/api/ast/style-edit', {
        projectId: currentProjectId,
        elementId: selectedElementId,
        changes,
      });
    },
    onSuccess: () => {
      setHasChanges(false);
      queryClient.invalidateQueries({ queryKey: ['element', currentProjectId, selectedElementId] });
      queryClient.invalidateQueries({ queryKey: ['git-status', currentProjectId] });
    },
  });

  const handleApply = () => {
    if (!currentProjectId || !selectedElementId) return;
    
    // Convert style values to Tailwind classes
    const changes: Record<string, any> = {};
    
    // Typography
    if (styleValues.fontWeight) changes.fontWeight = styleValues.fontWeight;
    if (styleValues.fontSize) changes.fontSize = styleValues.fontSize;
    if (styleValues.textColor) changes.textColor = styleValues.textColor;
    if (styleValues.backgroundColor) changes.backgroundColor = styleValues.backgroundColor;
    if (styleValues.padding) changes.padding = styleValues.padding;
    if (styleValues.margin) changes.margin = styleValues.margin;
    if (styleValues.display) changes.display = styleValues.display;
    if (styleValues.flexDirection) changes.flexDirection = styleValues.flexDirection;
    if (styleValues.gap) changes.gap = styleValues.gap;
    if (styleValues.borderRadius) changes.borderRadius = styleValues.borderRadius;
    if (styleValues.opacity !== undefined) changes.opacity = styleValues.opacity;
    
    applyStyleMutation.mutate(changes);
  };

  const handleReset = () => {
    if (elementData) {
      setStyleValues({
        fontFamily: elementData.fontFamily || 'Inter',
        fontWeight: elementData.fontWeight || 'normal',
        fontSize: elementData.fontSize || '16px',
        textColor: elementData.textColor || '#000000',
        backgroundColor: elementData.backgroundColor || '#ffffff',
      });
      setHasChanges(false);
    }
  };

  const aiStyleMutation = useMutation({
    mutationFn: async (intent: string) => {
      if (!currentProjectId || !selectedElementId) return;
      // TODO: Get userId from auth
      return api.post('/api/ai/style-edit', {
        projectId: currentProjectId,
        elementId: selectedElementId,
        intent,
        userId: 'temp', // TODO: Get from auth
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['element', currentProjectId, selectedElementId] });
    },
  });

  if (!selectedElementId) {
    return (
      <div className="w-80 border-l bg-white p-4">
        <p className="text-sm text-muted-foreground">Select an element to inspect</p>
      </div>
    );
  }

  return (
    <div className="w-80 border-l bg-white flex flex-col h-full">
      <div className="p-4 border-b">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold">Inspector</h2>
          {hasChanges && (
            <span className="text-xs text-orange-600 bg-orange-50 px-2 py-0.5 rounded">
              Unsaved
            </span>
          )}
        </div>
        {elementData && (
          <div className="text-xs text-muted-foreground space-y-1">
            <div>File: {elementData.filePath?.split('/').pop()}</div>
            {elementData.line && <div>Line: {elementData.line}</div>}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        <Tabs defaultValue="style" className="w-full">
          <TabsList className="w-full rounded-none border-b">
            <TabsTrigger value="style" className="flex-1">Style</TabsTrigger>
            <TabsTrigger value="layout" className="flex-1">Layout</TabsTrigger>
            <TabsTrigger value="ai" className="flex-1">AI</TabsTrigger>
          </TabsList>

          <TabsContent value="style" className="p-4 space-y-4 m-0">
            {/* Text/Content */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Content</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div>
                  <Label className="text-xs">Text Content</Label>
                  <Textarea
                    value={styleValues.textContent || ''}
                    onChange={(e) => updateStyleValue('textContent', e.target.value)}
                    className="text-sm"
                    rows={2}
                    placeholder="Edit text content..."
                  />
                </div>
              </CardContent>
            </Card>

            {/* Typography */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Typography</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label className="text-xs">Font Family</Label>
                  <Select
                    value={styleValues.fontFamily}
                    onValueChange={(value) => updateStyleValue('fontFamily', value)}
                  >
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Inter">Inter</SelectItem>
                      <SelectItem value="Roboto">Roboto</SelectItem>
                      <SelectItem value="Open Sans">Open Sans</SelectItem>
                      <SelectItem value="System">System</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Font Weight</Label>
                  <Select
                    value={styleValues.fontWeight}
                    onValueChange={(value) => updateStyleValue('fontWeight', value)}
                  >
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="normal">Normal</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="semibold">Semibold</SelectItem>
                      <SelectItem value="bold">Bold</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Font Size</Label>
                  <Input
                    value={styleValues.fontSize || ''}
                    onChange={(e) => updateStyleValue('fontSize', e.target.value)}
                    placeholder="text-sm, text-lg, etc."
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label className="text-xs">Line Height</Label>
                  <Input
                    value={styleValues.lineHeight || ''}
                    onChange={(e) => updateStyleValue('lineHeight', e.target.value)}
                    placeholder="leading-5, leading-6, etc."
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label className="text-xs">Letter Spacing</Label>
                  <Input
                    value={styleValues.letterSpacing || ''}
                    onChange={(e) => updateStyleValue('letterSpacing', e.target.value)}
                    placeholder="tracking-tight, etc."
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label className="text-xs">Text Align</Label>
                  <Select
                    value={styleValues.textAlign}
                    onValueChange={(value) => updateStyleValue('textAlign', value)}
                  >
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="left">Left</SelectItem>
                      <SelectItem value="center">Center</SelectItem>
                      <SelectItem value="right">Right</SelectItem>
                      <SelectItem value="justify">Justify</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {/* Color */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Color</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label className="text-xs">Text Color</Label>
                  <div className="flex gap-2">
                    <Input
                      type="color"
                      value={styleValues.textColor || '#000000'}
                      onChange={(e) => updateStyleValue('textColor', e.target.value)}
                      className="h-8 w-16 p-1"
                    />
                    <Input
                      value={styleValues.textColor || ''}
                      onChange={(e) => updateStyleValue('textColor', e.target.value)}
                      placeholder="text-gray-900, etc."
                      className="h-8 text-sm flex-1"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Background Color</Label>
                  <div className="flex gap-2">
                    <Input
                      type="color"
                      value={styleValues.backgroundColor || '#ffffff'}
                      onChange={(e) => updateStyleValue('backgroundColor', e.target.value)}
                      className="h-8 w-16 p-1"
                    />
                    <Input
                      value={styleValues.backgroundColor || ''}
                      onChange={(e) => updateStyleValue('backgroundColor', e.target.value)}
                      placeholder="bg-white, bg-blue-500, etc."
                      className="h-8 text-sm flex-1"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Spacing */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Spacing</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label className="text-xs">Padding</Label>
                  <Input
                    value={styleValues.padding || ''}
                    onChange={(e) => updateStyleValue('padding', e.target.value)}
                    placeholder="p-4, px-2 py-4, etc."
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label className="text-xs">Margin</Label>
                  <Input
                    value={styleValues.margin || ''}
                    onChange={(e) => updateStyleValue('margin', e.target.value)}
                    placeholder="m-4, mx-auto, etc."
                    className="h-8 text-sm"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Appearance */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Appearance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label className="text-xs">Border Radius</Label>
                  <Input
                    value={styleValues.borderRadius || ''}
                    onChange={(e) => updateStyleValue('borderRadius', e.target.value)}
                    placeholder="rounded, rounded-lg, etc."
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label className="text-xs">Opacity: {styleValues.opacity ?? 1}</Label>
                  <Slider
                    value={[styleValues.opacity ?? 1]}
                    onValueChange={([value]) => updateStyleValue('opacity', value)}
                    min={0}
                    max={1}
                    step={0.1}
                    className="w-full"
                  />
                </div>
                <div>
                  <Label className="text-xs">Box Shadow</Label>
                  <Input
                    value={styleValues.boxShadow || ''}
                    onChange={(e) => updateStyleValue('boxShadow', e.target.value)}
                    placeholder="shadow, shadow-lg, etc."
                    className="h-8 text-sm"
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="layout" className="p-4 space-y-4 m-0">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Layout</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label className="text-xs">Display</Label>
                  <Select
                    value={styleValues.display}
                    onValueChange={(value) => updateStyleValue('display', value)}
                  >
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="block">Block</SelectItem>
                      <SelectItem value="flex">Flex</SelectItem>
                      <SelectItem value="grid">Grid</SelectItem>
                      <SelectItem value="inline">Inline</SelectItem>
                      <SelectItem value="inline-block">Inline Block</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {styleValues.display === 'flex' && (
                  <>
                    <div>
                      <Label className="text-xs">Flex Direction</Label>
                      <Select
                        value={styleValues.flexDirection}
                        onValueChange={(value) => updateStyleValue('flexDirection', value)}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="row">Row</SelectItem>
                          <SelectItem value="col">Column</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs">Gap</Label>
                      <Input
                        value={styleValues.gap || ''}
                        onChange={(e) => updateStyleValue('gap', e.target.value)}
                        placeholder="gap-4, gap-x-2, etc."
                        className="h-8 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Justify Content</Label>
                      <Select
                        value={styleValues.justifyContent}
                        onValueChange={(value) => updateStyleValue('justifyContent', value)}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="start">Start</SelectItem>
                          <SelectItem value="center">Center</SelectItem>
                          <SelectItem value="end">End</SelectItem>
                          <SelectItem value="between">Between</SelectItem>
                          <SelectItem value="around">Around</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs">Align Items</Label>
                      <Select
                        value={styleValues.alignItems}
                        onValueChange={(value) => updateStyleValue('alignItems', value)}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="start">Start</SelectItem>
                          <SelectItem value="center">Center</SelectItem>
                          <SelectItem value="end">End</SelectItem>
                          <SelectItem value="stretch">Stretch</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs">Flex Wrap</Label>
                      <Select
                        value={styleValues.flexWrap}
                        onValueChange={(value) => updateStyleValue('flexWrap', value)}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="nowrap">No Wrap</SelectItem>
                          <SelectItem value="wrap">Wrap</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="ai" className="p-4 space-y-4 m-0">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Sparkles className="w-4 h-4" />
                  AI Assistant
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label className="text-xs">Style Intent</Label>
                  <Textarea
                    placeholder="e.g., 'make this card pop more but keep it accessible'"
                    className="text-sm"
                    rows={3}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && e.metaKey) {
                        const intent = e.currentTarget.value;
                        if (intent.trim()) {
                          aiStyleMutation.mutate(intent);
                        }
                      }
                    }}
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Press Cmd+Enter to apply
                  </p>
                </div>
                <Button
                  className="w-full"
                  onClick={() => {
                    const textarea = document.querySelector('textarea[placeholder*="make this card"]') as HTMLTextAreaElement;
                    if (textarea?.value.trim()) {
                      aiStyleMutation.mutate(textarea.value);
                    }
                  }}
                  disabled={aiStyleMutation.isPending}
                >
                  {aiStyleMutation.isPending ? 'Applying...' : 'Apply AI Styling'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Action buttons */}
      <div className="p-4 border-t space-y-2">
        <Button
          className="w-full"
          onClick={handleApply}
          disabled={!hasChanges || applyStyleMutation.isPending}
        >
          {applyStyleMutation.isPending ? 'Applying...' : 'Apply Changes'}
        </Button>
        <Button
          variant="outline"
          className="w-full"
          onClick={handleReset}
          disabled={!hasChanges}
        >
          <RotateCcw className="w-4 h-4 mr-2" />
          Reset
        </Button>
      </div>
    </div>
  );
}
