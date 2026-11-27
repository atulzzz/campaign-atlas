import type {
  Claim,
  Evidence,
  ResearchBrief,
  ResearchPlan,
  ResearchReport,
  ReportCell,
} from "../shared/contracts.js";

export function buildPlan(brief: ResearchBrief): ResearchPlan {
  const queryCount = brief.platforms.length * brief.dimensions.length * 2;
  return {
    platforms: brief.platforms.length,
    dimensions: brief.dimensions.length,
    queryCount,
    maxSources: brief.maxSources,
    estimatedMinutes: [3, 6],
    sourceRules: [
      "优先官方活动页、帮助中心和卖家大学",
      "代表商家与商品只做抽样，不声称全量覆盖",
      "事实、推断和建议分别记录",
    ],
    coveragePolicy: "公开信息优先；无法确认时明确标记信息缺口",
  };
}

export function buildDemoReport(
  taskId: string,
  brief: ResearchBrief,
): ResearchReport {
  const capturedAt = new Date().toISOString();
  const evidence: Evidence[] = [
    {
      id: `${taskId}-e1`,
      taskId,
      platform: "Lazada",
      dimension: "商家激励",
      title: "Lazada Sponsored Solutions · Mega Sales Accelerator",
      url: "https://www.lazadasolutions.com/id/id-news-updates/id-msa-incentive/",
      sourceLevel: "official",
      excerpt:
        "官方页面说明商家在 2026 年 11 月创建 MSA campaign 并产生符合条件的花费后，可获得 LSS 返券。",
      capturedAt,
      status: "valid",
    },
    {
      id: `${taskId}-e2`,
      taskId,
      platform: "TikTok Shop by Tokopedia",
      dimension: "代表商品",
      title: "TikTok Shop by Tokopedia · 大促报名指南",
      url: "https://seller-id.tokopedia.com/university/course?learning_id=6990692707829521&content_id=4839645519922960",
      sourceLevel: "official",
      excerpt:
        "卖家大学公开说明大促报名包含活动周期、价格差、平台补贴、商品资格和库存规则。",
      capturedAt,
      status: "valid",
    },
    {
      id: `${taskId}-e3`,
      taskId,
      platform: "Shopee",
      dimension: "活动周期",
      title: "Shopee Indonesia · 11.11 Big Sale 公开报道",
      url: "https://m.antaranews.com/berita/5813911/shopee-gandeng-no-na-padukan-musik-dan-budaya-lokal-di-1111-big-sale",
      sourceLevel: "reputable",
      excerpt:
        "公开报道提到活动周期为 2026 年 10 月 25 日至 11 月 11 日，并介绍了闪购、优惠券和主题日等形式。",
      capturedAt,
      status: "valid",
    },
    {
      id: `${taskId}-e4`,
      taskId,
      platform: "Lazada",
      dimension: "内容与直播",
      title: "Lazada 内容渠道公开来源缺口",
      url: "",
      sourceLevel: "unknown",
      excerpt: "当前公开来源不足以确认该平台的达人直播和内容分发策略。",
      capturedAt,
      status: "insufficient",
    },
  ];

  const claims: Claim[] = [
    {
      id: `${taskId}-c1`,
      taskId,
      platform: "Lazada",
      dimension: "商家激励",
      text: "Lazada 提供基于广告投入的返券激励。",
      kind: "fact",
      status: "verified",
      evidenceIds: [`${taskId}-e1`],
    },
    {
      id: `${taskId}-c2`,
      taskId,
      platform: "TikTok Shop by Tokopedia",
      dimension: "代表商品",
      text: "大促报名同时约束活动价格、补贴资格和库存。",
      kind: "fact",
      status: "verified",
      evidenceIds: [`${taskId}-e2`],
    },
    {
      id: `${taskId}-c3`,
      taskId,
      platform: "Shopee",
      dimension: "活动周期",
      text: "Shopee 使用长周期主题日与闪购、优惠券组合推动大促。",
      kind: "fact",
      status: "partial",
      evidenceIds: [`${taskId}-e3`],
    },
    {
      id: `${taskId}-c4`,
      taskId,
      platform: "Lazada",
      dimension: "内容与直播",
      text: "无法从当前公开资料确认 Lazada 的内容与直播策略。",
      kind: "fact",
      status: "insufficient",
      evidenceIds: [`${taskId}-e4`],
    },
  ];

  const cells: ReportCell[] = [
    {
      platform: "Shopee",
      dimension: "活动周期",
      value: "长周期 + 主题日",
      claimIds: [`${taskId}-c3`],
      status: "partial",
    },
    {
      platform: "Lazada",
      dimension: "商家激励",
      value: "广告消耗返券",
      claimIds: [`${taskId}-c1`],
      status: "verified",
    },
    {
      platform: "TikTok Shop by Tokopedia",
      dimension: "代表商品",
      value: "价格 / 补贴 / 库存约束",
      claimIds: [`${taskId}-c2`],
      status: "verified",
    },
    {
      platform: "Lazada",
      dimension: "内容与直播",
      value: "证据不足",
      claimIds: [`${taskId}-c4`],
      status: "insufficient",
    },
  ];

  return {
    taskId,
    generatedAt: capturedAt,
    sampleSize: new Set(
      evidence.map((item) => item.url).filter((url) => url.length > 0),
    ).size,
    summary:
      "三个平台在补贴对象与内容打法上存在差异。当前样例确认了 Lazada 的广告返券、TikTok Shop 的商品活动约束，以及 Shopee 的长周期主题日机制；内容渠道仍有明确证据缺口。",
    cells,
    claims,
    evidence,
    recommendations: [
      "将用户补贴与商家补贴分开评估，避免用同一种 ROI 口径比较。",
      "用主题日和直播时段承接优惠，而不是只增加券面额。",
      "补充 Lazada 内容渠道证据后再决定是否复制其打法。",
    ],
    gaps: [
      "无法从公开信息确认平台补贴总预算。",
      "无法从公开信息确认活动 GMV、转化率和流量分配。",
      "代表商品仅为演示样本，不代表全平台 SKU。",
    ],
  };
}
