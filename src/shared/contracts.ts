// 前后端共享的数据契约，定义任务、计划、事件、证据、结论和报告数据结构
export const PLATFORMS = [
  "Shopee",
  "Lazada",
  "TikTok Shop by Tokopedia",
] as const;

export const RESEARCH_DIMENSIONS = [
  "活动周期",
  "消费者优惠",
  "商家激励",
  "内容与直播",
  "代表商品",
] as const;

export type Platform = (typeof PLATFORMS)[number];
export type ResearchDimension = (typeof RESEARCH_DIMENSIONS)[number];

export type TaskStatus =
  | "queued"
  | "planning"
  | "collecting"
  | "analyzing"
  | "auditing"
  | "completed"
  | "failed"
  | "cancelled";

export type TaskEventType =
  | "task.created"
  | "task.planning"
  | "task.plan_ready"
  | "task.collecting"
  | "source.found"
  | "task.analyzing"
  | "task.auditing"
  | "task.report_ready"
  | "task.completed"
  | "task.failed"
  | "task.cancelled";

export interface ResearchBrief {
  market: string;
  campaign: string;
  platforms: Platform[];
  dimensions: ResearchDimension[];
  decision: string;
  maxSources: number;
}

export interface ResearchTask {
  id: string;
  brief: ResearchBrief;
  mode: "demo" | "live";
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchPlan {
  platforms: number;
  dimensions: number;
  queryCount: number;
  maxSources: number;
  estimatedMinutes: [number, number];
  sourceRules: string[];
  coveragePolicy: string;
}

export interface TaskEvent {
  id: number;
  taskId: string;
  seq: number;
  type: TaskEventType;
  stage: TaskStatus;
  message: string;
  progress: number;
  payload: Record<string, unknown>;
  createdAt: string;
}

export type SourceLevel = "official" | "reputable" | "community" | "unknown";
export type EvidenceStatus = "valid" | "conflicting" | "insufficient";

export interface Evidence {
  id: string;
  taskId: string;
  platform: Platform;
  dimension: ResearchDimension;
  title: string;
  url: string;
  sourceLevel: SourceLevel;
  excerpt: string;
  capturedAt: string;
  status: EvidenceStatus;
}

export type ClaimKind = "fact" | "inference" | "recommendation";
export type ClaimStatus =
  | "verified"
  | "partial"
  | "conflicting"
  | "insufficient";

export interface Claim {
  id: string;
  taskId: string;
  platform: Platform;
  dimension: ResearchDimension;
  text: string;
  kind: ClaimKind;
  status: ClaimStatus;
  evidenceIds: string[];
}

export interface ReportCell {
  platform: Platform;
  dimension: ResearchDimension;
  value: string;
  claimIds: string[];
  status: ClaimStatus;
}

export interface ResearchReport {
  taskId: string;
  generatedAt: string;
  sampleSize: number;
  summary: string;
  cells: ReportCell[];
  claims: Claim[];
  evidence: Evidence[];
  recommendations: string[];
  gaps: string[];
}

export interface CreateTaskRequest {
  brief: ResearchBrief;
}

export interface CreateTaskResponse {
  task: ResearchTask;
  plan: ResearchPlan;
}
