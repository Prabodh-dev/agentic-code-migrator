import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { AnalysisResult } from "@/lib/analysis/types";
import type { SourceFile } from "@/lib/files";
import type { ProviderId } from "@/lib/llm/types";
import type { RewriteRecord } from "@/lib/rewrite";
import type { SkippedFile } from "@/lib/upload";
import type { ValidationResult } from "@/lib/validation/types";

export type MigrationStep = {
  stepNumber: number;
  title: string;
  description: string;
  affectedFiles: string[];
  changes: string[];
  reasoning: string;
  estimatedTime: string;
};

export type MigrationPlan = {
  steps: MigrationStep[];
  totalSteps: number;
  overallStrategy: string;
};

type MigrationData = {
  files: SourceFile[];
  skipped: SkippedFile[];
  migrationGoal: string;
  provider: ProviderId;
  /** Whether JSON, CSS and Markdown files are rewritten too. */
  includeOtherFiles: boolean;
  analysisResult: AnalysisResult | null;
  migrationPlan: MigrationPlan | null;
  /** Both keyed by the original path. */
  rewrites: Record<string, RewriteRecord>;
  validations: Record<string, ValidationResult>;
  agentLog: string[];
};

type MigrationStore = MigrationData & {
  /** Set when the session no longer fits in browser storage. */
  storageFull: boolean;
  startMigration: (files: SourceFile[], skipped: SkippedFile[], goal: string) => void;
  setProvider: (provider: ProviderId) => void;
  setIncludeOtherFiles: (include: boolean) => void;
  setAnalysisResult: (result: AnalysisResult | null) => void;
  setMigrationPlan: (plan: MigrationPlan | null) => void;
  clearRewrites: () => void;
  saveRewrite: (record: RewriteRecord) => void;
  clearValidations: () => void;
  saveValidation: (originalPath: string, result: ValidationResult) => void;
  addLog: (message: string) => void;
  reset: () => void;
};

const STORAGE_KEY = "codeshift-session";

const emptyData: MigrationData = {
  files: [],
  skipped: [],
  migrationGoal: "",
  provider: "ollama",
  includeOtherFiles: false,
  analysisResult: null,
  migrationPlan: null,
  rewrites: {},
  validations: {},
  agentLog: [],
};

/**
 * sessionStorage that survives a full quota: the stale copy is removed and the
 * app keeps working from memory.
 */
const quotaSafeStorage: StateStorage = {
  getItem: (name) => sessionStorage.getItem(name),
  removeItem: (name) => sessionStorage.removeItem(name),
  setItem: (name, value) => {
    try {
      sessionStorage.setItem(name, value);
    } catch {
      sessionStorage.removeItem(name);
      // Guarded, because setting state writes to storage again.
      if (!useMigrationStore.getState().storageFull) {
        useMigrationStore.setState({ storageFull: true });
      }
    }
  },
};

export const useMigrationStore = create<MigrationStore>()(
  persist(
    (set) => ({
      ...emptyData,
      storageFull: false,
      startMigration: (files, skipped, migrationGoal) =>
        set((state) => ({
          ...emptyData,
          provider: state.provider,
          files,
          skipped,
          migrationGoal,
          storageFull: false,
        })),
      setProvider: (provider) => set({ provider }),
      setIncludeOtherFiles: (includeOtherFiles) => set({ includeOtherFiles }),
      setAnalysisResult: (analysisResult) =>
        set({ analysisResult, migrationPlan: null, rewrites: {}, validations: {} }),
      setMigrationPlan: (migrationPlan) => set({ migrationPlan, rewrites: {}, validations: {} }),
      clearRewrites: () => set({ rewrites: {}, validations: {} }),
      saveRewrite: (record) =>
        set((state) => {
          const validations = { ...state.validations };
          delete validations[record.originalPath];
          return { rewrites: { ...state.rewrites, [record.originalPath]: record }, validations };
        }),
      clearValidations: () => set({ validations: {} }),
      saveValidation: (originalPath, result) =>
        set((state) => ({ validations: { ...state.validations, [originalPath]: result } })),
      addLog: (message) =>
        set((state) => ({
          agentLog: [...state.agentLog, `[${new Date().toLocaleTimeString()}] ${message}`],
        })),
      reset: () => set({ ...emptyData, storageFull: false }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => quotaSafeStorage),
      // Restored after mount, so server and client render the same first frame.
      skipHydration: true,
      partialize: (state): MigrationData => ({
        files: state.files,
        skipped: state.skipped,
        migrationGoal: state.migrationGoal,
        provider: state.provider,
        includeOtherFiles: state.includeOtherFiles,
        analysisResult: state.analysisResult,
        migrationPlan: state.migrationPlan,
        rewrites: state.rewrites,
        validations: state.validations,
        agentLog: state.agentLog,
      }),
    },
  ),
);
