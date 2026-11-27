import type {
  CreateTaskRequest,
  CreateTaskResponse,
  ResearchReport,
  ResearchTask,
  TaskEvent,
} from "./shared/contracts";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(path, {
    ...init,
    headers,
  });
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? `Request failed with ${response.status}`);
  }
  return body;
}

export function createTask(
  payload: CreateTaskRequest,
): Promise<CreateTaskResponse> {
  return request<CreateTaskResponse>("/api/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getTask(
  taskId: string,
): Promise<{ task: ResearchTask; plan: import("./shared/contracts").ResearchPlan }> {
  return request<{
    task: ResearchTask;
    plan: import("./shared/contracts").ResearchPlan;
  }>(`/api/tasks/${taskId}`);
}

export function cancelTask(taskId: string): Promise<{ task: ResearchTask }> {
  return request<{ task: ResearchTask }>(`/api/tasks/${taskId}/cancel`, {
    method: "POST",
  });
}

export function getReport(
  taskId: string,
): Promise<{ report: ResearchReport; task: ResearchTask }> {
  return request<{ report: ResearchReport; task: ResearchTask }>(
    `/api/tasks/${taskId}/report`,
  );
}

export function subscribeToTask(
  taskId: string,
  afterSeq: number,
  onEvent: (event: TaskEvent) => void,
  onConnectionError: () => void,
): () => void {
  const source = new EventSource(
    `/api/tasks/${taskId}/events?after=${afterSeq}`,
  );
  source.onmessage = (message) => {
    onEvent(JSON.parse(message.data) as TaskEvent);
  };
  source.onerror = () => {
    onConnectionError();
  };
  return () => source.close();
}
