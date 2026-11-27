import { create } from "zustand";
import type {
  ResearchPlan,
  ResearchReport,
  ResearchTask,
  TaskEvent,
  TaskStatus,
} from "../shared/contracts";

export type AppView = "create" | "workspace" | "report";

interface ResearchState {
  view: AppView;
  task: ResearchTask | null;
  plan: ResearchPlan | null;
  events: TaskEvent[];
  report: ResearchReport | null;
  error: string | null;
  setView: (view: AppView) => void;
  startRun: (task: ResearchTask, plan: ResearchPlan) => void;
  appendEvent: (event: TaskEvent) => void;
  setReport: (report: ResearchReport) => void;
  setTask: (task: ResearchTask) => void;
  updateTaskStatus: (status: TaskStatus) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

export const useResearchStore = create<ResearchState>((set) => ({
  view: "create",
  task: null,
  plan: null,
  events: [],
  report: null,
  error: null,
  setView: (view) => set({ view }),
  startRun: (task, plan) =>
    set({
      task,
      plan,
      events: [],
      report: null,
      error: null,
      view: "workspace",
    }),
  appendEvent: (event) =>
    set((state) => {
      if (state.events.some((item) => item.seq === event.seq)) {
        return state;
      }
      return {
        events: [...state.events, event].sort((a, b) => a.seq - b.seq),
      };
    }),
  setReport: (report) => set({ report }),
  setTask: (task) =>
    set((state) => ({
      task,
      view:
        task.status === "completed" && state.report ? "report" : state.view,
    })),
  updateTaskStatus: (status) =>
    set((state) =>
      state.task
        ? {
            task: {
              ...state.task,
              status,
              updatedAt: new Date().toISOString(),
            },
          }
        : state,
    ),
  setError: (error) => set({ error }),
  reset: () =>
    set({
      view: "create",
      task: null,
      plan: null,
      events: [],
      report: null,
      error: null,
    }),
}));
