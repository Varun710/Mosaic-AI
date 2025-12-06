import { create } from 'zustand';

interface AppState {
  selectedElementId: string | null;
  currentProjectId: string | null;
  setSelectedElement: (elementId: string | null) => void;
  setCurrentProject: (projectId: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  selectedElementId: null,
  currentProjectId: null,
  setSelectedElement: (elementId) => set({ selectedElementId: elementId }),
  setCurrentProject: (projectId) => set({ currentProjectId: projectId }),
}));

