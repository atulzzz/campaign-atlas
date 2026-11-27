// 前端页面与流程控制，提交任务、订阅事件、显示进度、恢复任务并渲染报告
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  cancelTask,
  createTask,
  getReport,
  getTask,
  subscribeToTask,
} from "./api";
import {
  PLATFORMS,
  RESEARCH_DIMENSIONS,
  type Evidence,
  type Platform,
  type ResearchBrief,
  type ResearchDimension,
  type ResearchReport,
  type TaskStatus,
} from "./shared/contracts";
import { useResearchStore, type AppView } from "./store/useResearchStore";

const defaultBrief: ResearchBrief = {
  market: "印度尼西亚",
  campaign: "2026 · 11.11",
  platforms: [...PLATFORMS],
  dimensions: [...RESEARCH_DIMENSIONS],
  decision: "识别三类补贴机制的组合方式，作为下一轮平台大促方案输入",
  maxSources: 36,
};
const ACTIVE_TASK_KEY = "campaign-atlas.active-task";

const stageOrder: TaskStatus[] = [
  "queued",
  "planning",
  "collecting",
  "analyzing",
  "auditing",
  "completed",
];

const stageNames: Record<TaskStatus, string> = {
  queued: "任务排队",
  planning: "生成计划",
  collecting: "采集来源",
  analyzing: "分析证据",
  auditing: "交叉审核",
  completed: "报告完成",
  failed: "失败",
  cancelled: "已取消",
};

export function App() {
  const {
    view,
    task,
    plan,
    events,
    report,
    error,
    setView,
    startRun,
    appendEvent,
    setReport,
    setTask,
    updateTaskStatus,
    setError,
    reset,
  } = useResearchStore();
  const streamRef = useRef<(() => void) | null>(null);
  const restoreAttemptedRef = useRef(false);
  const [starting, setStarting] = useState(false);
  const [selectedEvidence, setSelectedEvidence] = useState<Evidence | null>(
    null,
  );

  useEffect(() => () => streamRef.current?.(), []);

  useEffect(() => {
    if (restoreAttemptedRef.current) return;
    restoreAttemptedRef.current = true;
    const taskId = window.localStorage.getItem(ACTIVE_TASK_KEY);
    if (!taskId) return;

    void getTask(taskId)
      .then(async ({ task: restoredTask, plan: restoredPlan }) => {
        startRun(restoredTask, restoredPlan);
        if (restoredTask.status === "completed") {
          const { report: restoredReport, task: completedTask } =
            await getReport(taskId);
          startRun(completedTask, restoredPlan);
          setReport(restoredReport);
          setView("report");
          return;
        }
        attachStream(taskId, 0);
      })
      .catch(() => {
        window.localStorage.removeItem(ACTIVE_TASK_KEY);
      });
  }, []);

  function attachStream(taskId: string, afterSeq = 0) {
    streamRef.current?.();
    streamRef.current = subscribeToTask(
      taskId,
      afterSeq,
      (event) => {
        appendEvent(event);
        updateTaskStatus(event.stage);
        const payloadReport = event.payload.report;
        if (event.type === "task.report_ready" && payloadReport) {
          setReport(payloadReport as ResearchReport);
        }
        if (event.type === "task.failed" || event.type === "task.cancelled") {
          streamRef.current?.();
          streamRef.current = null;
        }
        if (event.type === "task.completed") {
          streamRef.current?.();
          streamRef.current = null;
          void getReport(taskId)
            .then(({ report: completedReport, task: completedTask }) => {
              setReport(completedReport);
              setTask(completedTask);
              setView("report");
            })
            .catch((err: unknown) => {
              setError(err instanceof Error ? err.message : "无法读取调研报告");
            });
        }
      },
      () => {
        setError("实时连接暂时中断，浏览器会自动重连");
      },
    );
  }

  async function handleCreate(brief: ResearchBrief) {
    setStarting(true);
    setError(null);
    try {
      const response = await createTask({ brief });
      window.localStorage.setItem(ACTIVE_TASK_KEY, response.task.id);
      startRun(response.task, response.plan);
      attachStream(response.task.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建任务失败");
    } finally {
      setStarting(false);
    }
  }

  async function handleCancel() {
    if (!task) return;
    try {
      const response = await cancelTask(task.id);
      setTask(response.task);
      streamRef.current?.();
      streamRef.current = null;
    } catch (err) {
      setError(err instanceof Error ? err.message : "取消任务失败");
    }
  }

  function navigate(next: AppView) {
    if (next !== "create" && !task) return;
    if (next === "report" && !report) return;
    setView(next);
  }

  function handleReset() {
    streamRef.current?.();
    streamRef.current = null;
    window.localStorage.removeItem(ACTIVE_TASK_KEY);
    reset();
  }

  const currentStatus =
    task && ["completed", "failed", "cancelled"].includes(task.status)
      ? task.status
      : (events.at(-1)?.stage ?? task?.status ?? "queued");

  return (
    <div className="app-frame">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <span />
          </div>
          <div>
            <strong>Campaign Atlas</strong>
            <small>平台大促策略调研</small>
          </div>
        </div>
        <div className="top-status">
          <span className="status-pill">
            <i />
            演示模式
          </span>
          <span className="avatar">运营</span>
        </div>
      </header>

      <div className="app-shell">
        <aside className="sidebar">
          <span className="sidebar-label">工作区</span>
          <button
            className={view === "create" ? "nav-item active" : "nav-item"}
            onClick={() => navigate("create")}
          >
            <span className="nav-glyph">＋</span>新建调研
          </button>
          <button
            className={view === "workspace" ? "nav-item active" : "nav-item"}
            onClick={() => navigate("workspace")}
            disabled={!task}
          >
            <span className="nav-glyph">◎</span>实时调研
          </button>
          <button
            className={view === "report" ? "nav-item active" : "nav-item"}
            onClick={() => navigate("report")}
            disabled={!report}
          >
            <span className="nav-glyph">▤</span>策略报告
          </button>
          <div className="workspace-note">
            <strong>当前空间</strong>
            印尼市场 · 增长运营
          </div>
        </aside>

        <main className="main">
          <nav className="stage-tabs" aria-label="调研阶段">
            {(
              [
                ["create", "1", "定义任务"],
                ["workspace", "2", "实时调研"],
                ["report", "3", "策略报告"],
              ] as const
            ).map(([stage, number, label]) => (
              <button
                key={stage}
                className={view === stage ? "active" : ""}
                onClick={() => navigate(stage)}
                disabled={
                  (stage === "workspace" && !task) ||
                  (stage === "report" && !report)
                }
              >
                <span>{number}</span>
                {label}
              </button>
            ))}
          </nav>

          {error && <div className="error-banner">{error}</div>}
          {view === "create" && (
            <CreateView starting={starting} onCreate={handleCreate} />
          )}
          {view === "workspace" && (
            <WorkspaceView
              events={events}
              plan={plan}
              status={currentStatus}
              onCancel={handleCancel}
              onOpenReport={() => navigate("report")}
            />
          )}
          {view === "report" && report && (
            <ReportView
              report={report}
              selectedEvidence={selectedEvidence}
              onSelectEvidence={setSelectedEvidence}
              onReset={handleReset}
            />
          )}
        </main>
      </div>
    </div>
  );
}

function CreateView({
  starting,
  onCreate,
}: {
  starting: boolean;
  onCreate: (brief: ResearchBrief) => Promise<void>;
}) {
  const [brief, setBrief] = useState(defaultBrief);

  function togglePlatform(platform: Platform) {
    setBrief((current) => ({
      ...current,
      platforms: current.platforms.includes(platform)
        ? current.platforms.filter((item) => item !== platform)
        : [...current.platforms, platform],
    }));
  }

  function toggleDimension(dimension: ResearchDimension) {
    setBrief((current) => ({
      ...current,
      dimensions: current.dimensions.includes(dimension)
        ? current.dimensions.filter((item) => item !== dimension)
        : [...current.dimensions, dimension],
    }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const validSourceBudget =
      Number.isInteger(brief.maxSources) &&
      brief.maxSources >= 3 &&
      brief.maxSources <= 60;
    if (
      !brief.platforms.length ||
      !brief.dimensions.length ||
      !validSourceBudget
    ) {
      return;
    }
    void onCreate(brief);
  }

  const validSourceBudget =
    Number.isInteger(brief.maxSources) &&
    brief.maxSources >= 3 &&
    brief.maxSources <= 60;

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">新建研究</span>
          <h1>定义一次平台大促调研</h1>
          <p>先确定市场、平台和决策问题，Agent 再生成可审阅的调研计划。</p>
        </div>
        <span className="outline-pill">仅使用公开信息</span>
      </div>

      <form className="create-grid" onSubmit={submit}>
        <section className="panel form-panel">
          <div className="field-grid">
            <label className="field">
              <span>目标市场</span>
              <select
                value={brief.market}
                onChange={(event) =>
                  setBrief({ ...brief, market: event.target.value })
                }
              >
                <option>印度尼西亚</option>
              </select>
            </label>
            <label className="field">
              <span>大促节点</span>
              <select
                value={brief.campaign}
                onChange={(event) =>
                  setBrief({ ...brief, campaign: event.target.value })
                }
              >
                <option>2026 · 11.11</option>
                <option>2026 · 12.12</option>
              </select>
            </label>
            <div className="field field-full">
              <label htmlFor="campaign-max-sources">来源预算</label>
              <div className="source-budget-row">
                <div className="number-control">
                  <input
                    id="campaign-max-sources"
                    type="number"
                    min={3}
                    max={60}
                    step={1}
                    value={brief.maxSources}
                    aria-invalid={!validSourceBudget}
                    aria-describedby="campaign-max-sources-help"
                    onChange={(event) =>
                      setBrief({
                        ...brief,
                        maxSources: Number(event.target.value),
                      })
                    }
                  />
                  <span>个来源</span>
                </div>
                <p
                  className={
                    validSourceBudget ? "field-hint" : "field-hint invalid"
                  }
                  id="campaign-max-sources-help"
                >
                  整个任务共享的来源上限，按去重后的唯一 URL 计数（3–60）。
                </p>
              </div>
            </div>
            <div className="field field-full">
              <span>调研平台</span>
              <div className="chips">
                {PLATFORMS.map((platform) => (
                  <label
                    className={
                      brief.platforms.includes(platform)
                        ? "chip selected"
                        : "chip"
                    }
                    key={platform}
                  >
                    <input
                      type="checkbox"
                      checked={brief.platforms.includes(platform)}
                      onChange={() => togglePlatform(platform)}
                    />
                    {platform}
                  </label>
                ))}
              </div>
            </div>
            <div className="field field-full">
              <span>重点维度</span>
              <div className="chips">
                {RESEARCH_DIMENSIONS.map((dimension) => (
                  <label
                    className={
                      brief.dimensions.includes(dimension)
                        ? "chip selected"
                        : "chip"
                    }
                    key={dimension}
                  >
                    <input
                      type="checkbox"
                      checked={brief.dimensions.includes(dimension)}
                      onChange={() => toggleDimension(dimension)}
                    />
                    {dimension}
                  </label>
                ))}
              </div>
            </div>
            <label className="field field-full">
              <span>本次需要支持的运营决策</span>
              <textarea
                rows={3}
                value={brief.decision}
                onChange={(event) =>
                  setBrief({ ...brief, decision: event.target.value })
                }
              />
            </label>
          </div>
        </section>

        <aside className="panel plan-panel">
          <span className="eyebrow">预期调研计划</span>
          <h2>
            {brief.platforms.length} 个平台 · {brief.dimensions.length} 个维度
          </h2>
          <ul className="plain-list">
            <li>
              <b>官方优先</b>
              活动页、帮助中心和卖家大学
            </li>
            <li>
              <b>代表样本</b>
              商品用于验证机制，不承诺全量覆盖
            </li>
            <li>
              <b>证据审核</b>
              事实、推断与建议分别标记
            </li>
          </ul>
          <div className="budget-card">
            <div>
              <span>最多采集来源</span>
              <strong>{brief.maxSources} 个</strong>
            </div>
            <div>
              <span>预计时长</span>
              <strong>3–6 分钟</strong>
            </div>
            <div>
              <span>当前模式</span>
              <strong>演示数据</strong>
            </div>
          </div>
          <button
            className="primary-button"
            type="submit"
            disabled={
              starting ||
              !brief.platforms.length ||
              !brief.dimensions.length ||
              !validSourceBudget
            }
          >
            {starting ? "正在创建任务…" : "生成计划并开始调研"}
          </button>
        </aside>
      </form>
    </>
  );
}

function WorkspaceView({
  events,
  plan,
  status,
  onCancel,
  onOpenReport,
}: {
  events: ReturnType<typeof useResearchStore.getState>["events"];
  plan: ReturnType<typeof useResearchStore.getState>["plan"];
  status: TaskStatus;
  onCancel: () => Promise<void>;
  onOpenReport: () => void;
}) {
  const last = events.at(-1);
  const progress = ["completed", "failed", "cancelled"].includes(status)
    ? 100
    : (last?.progress ?? 5);
  const evidenceEvents = events
    .map((event) => event.payload.evidence as Evidence | undefined)
    .filter((evidence): evidence is Evidence => Boolean(evidence));
  const isTerminal = ["completed", "failed", "cancelled"].includes(status);

  return (
    <>
      <div className="run-bar">
        <div className="run-title">
          <h1>印尼 11.11 · 平台活动策略调研</h1>
          <span className={`status-pill ${status}`}>
            <i />
            {stageNames[status]} · {progress}%
          </span>
        </div>
        <div className="button-row">
          <button
            className="secondary-button"
            onClick={() => void onCancel()}
            disabled={isTerminal}
          >
            取消调研
          </button>
          <button
            className="text-button"
            onClick={onOpenReport}
            disabled={
              !events.some((event) => event.type === "task.report_ready")
            }
          >
            查看阶段性结果
          </button>
        </div>
      </div>
      <div className="progress-track" aria-label={`调研进度 ${progress}%`}>
        <span style={{ width: `${progress}%` }} />
      </div>

      <div className="workspace-grid">
        <section className="panel compact-panel">
          <PanelTitle
            title="执行步骤"
            meta={`${plan?.queryCount ?? 0} 条查询`}
          />
          <div className="flow-list">
            {stageOrder.map((stage) => {
              const currentIndex = stageOrder.indexOf(status);
              const stageIndex = stageOrder.indexOf(stage);
              const state =
                status === "completed"
                  ? "done"
                  : stageIndex < currentIndex
                    ? "done"
                    : stageIndex === currentIndex
                      ? "active"
                      : "";
              return (
                <div className={`flow-item ${state}`} key={stage}>
                  <span>{state === "done" ? "✓" : stageIndex + 1}</span>
                  <div>
                    {stageNames[stage]}
                    <small>
                      {state === "done"
                        ? "已完成"
                        : state === "active"
                          ? "进行中"
                          : "等待执行"}
                    </small>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel event-panel">
          <PanelTitle title="实时执行轨迹" meta="可刷新恢复" />
          {events.length ? (
            <div className="timeline">
              {events
                .filter((event) => event.type !== "task.created")
                .map((event) => (
                  <article key={event.seq} className="timeline-item">
                    <time>
                      {new Date(event.createdAt).toLocaleTimeString("zh-CN", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </time>
                    <div>
                      <strong>{event.message}</strong>
                      <small>
                        阶段：{stageNames[event.stage]} · 事件 #{event.seq}
                      </small>
                    </div>
                  </article>
                ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-mark">◎</span>
              <p>任务即将开始，正在连接事件流…</p>
            </div>
          )}
        </section>

        <section className="panel evidence-panel">
          <PanelTitle title="证据流" meta={`${evidenceEvents.length} 条`} />
          <div className="evidence-stack">
            {evidenceEvents.length ? (
              evidenceEvents.map((evidence) => (
                <article className="evidence-card" key={evidence.id}>
                  <div className="evidence-source">
                    <strong>{evidence.title}</strong>
                    <span>
                      {evidence.sourceLevel === "official" ? "官方" : "公开"}
                    </span>
                  </div>
                  <p>{evidence.excerpt}</p>
                  <small>
                    {evidence.platform} · {evidence.dimension}
                  </small>
                </article>
              ))
            ) : (
              <p className="muted-copy">证据会随着采集进度出现在这里。</p>
            )}
          </div>
        </section>
      </div>
      <p className="demo-note">
        演示数据 · 用于验证端到端交互，不是正式调研结论
      </p>
    </>
  );
}

function ReportView({
  report,
  selectedEvidence,
  onSelectEvidence,
  onReset,
}: {
  report: NonNullable<ReturnType<typeof useResearchStore.getState>["report"]>;
  selectedEvidence: Evidence | null;
  onSelectEvidence: (evidence: Evidence) => void;
  onReset: () => void;
}) {
  const dimensions = RESEARCH_DIMENSIONS.filter((dimension) =>
    report.cells.some((cell) => cell.dimension === dimension),
  );
  const byPlatform = new Map(
    report.cells.map((cell) => [`${cell.platform}:${cell.dimension}`, cell]),
  );

  function inspectClaim(claimId: string) {
    const claim = report.claims.find((item) => item.id === claimId);
    const evidence = report.evidence.find(
      (item) => item.id === claim?.evidenceIds[0],
    );
    if (evidence) onSelectEvidence(evidence);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">平台策略报告</span>
          <h1>印尼 11.11 · 竞品活动结构</h1>
          <p>
            {PLATFORMS.length} 个平台 · {report.sampleSize} 个来源 ·{" "}
            {new Date(report.generatedAt).toLocaleString("zh-CN")}
          </p>
        </div>
        <div className="button-row">
          <span className="status-pill completed">
            <i />
            已完成 · 证据可追溯
          </span>
          <button className="secondary-button" onClick={onReset}>
            新建调研
          </button>
        </div>
      </div>

      <section className="summary-panel">
        <span className="eyebrow">一句话结论</span>
        <p>{report.summary}</p>
      </section>

      <div className="report-grid">
        <section className="panel report-table-panel">
          <PanelTitle
            title="机制对比矩阵"
            meta={`${report.claims.length} 条结论 · ${report.gaps.length} 个缺口`}
          />
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>维度</th>
                  {PLATFORMS.map((platform) => (
                    <th key={platform}>{platform}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dimensions.map((dimension) => (
                  <tr key={dimension}>
                    <td>{dimension}</td>
                    {PLATFORMS.map((platform) => {
                      const cell = byPlatform.get(`${platform}:${dimension}`);
                      return (
                        <td key={platform}>
                          {cell ? (
                            <>
                              <span>{cell.value}</span>
                              <button
                                className="cite-button"
                                onClick={() => inspectClaim(cell.claimIds[0])}
                                disabled={!cell.claimIds.length}
                              >
                                {cell.status === "verified"
                                  ? "已确认"
                                  : cell.status === "partial"
                                    ? "部分验证"
                                    : "证据不足"}
                              </button>
                            </>
                          ) : (
                            <span className="muted-copy">本次未覆盖</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="panel recommendation-panel">
          <PanelTitle title="给运营的判断" meta="建议，不是事实" />
          <ol className="recommendation-list">
            {report.recommendations.map((recommendation) => (
              <li key={recommendation}>{recommendation}</li>
            ))}
          </ol>
          <div className="gap-card">
            <strong>公开数据边界</strong>
            <ul>
              {report.gaps.map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <section className="panel evidence-detail">
        {selectedEvidence ? (
          <>
            <PanelTitle
              title={`证据 · ${selectedEvidence.title}`}
              meta={
                selectedEvidence.sourceLevel === "official"
                  ? "官方来源"
                  : "公开来源"
              }
            />
            <p>{selectedEvidence.excerpt}</p>
            {selectedEvidence.url && (
              <a href={selectedEvidence.url} target="_blank" rel="noreferrer">
                {selectedEvidence.url}
              </a>
            )}
          </>
        ) : (
          <div className="empty-state inline">
            <span className="empty-mark">↗</span>
            <p>点击矩阵中的结论状态，查看对应证据和来源。</p>
          </div>
        )}
      </section>
      <p className="demo-note">
        演示数据 · 报告用于展示信息架构和交互，不是正式调研结论
      </p>
    </>
  );
}

function PanelTitle({ title, meta }: { title: string; meta: string }) {
  return (
    <div className="panel-title">
      <h2>{title}</h2>
      <span>{meta}</span>
    </div>
  );
}
