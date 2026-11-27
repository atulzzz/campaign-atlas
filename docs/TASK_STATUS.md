| 状态         | 含义                               | 进入后主要做什么                                      | 允许的下一步                                     |
| ------------ | ---------------------------------- | ----------------------------------------------------- | ------------------------------------------------ |
| `queued`     | 任务已创建并持久化，但尚未真正执行 | 等待 Runner 领取任务                                  | `planning`、`cancelled`、`failed`                |
| `planning`   | 正在生成调研计划                   | 拆解平台和维度，生成查询矩阵、来源规则、预算          | `collecting`、`cancelled`、`failed`              |
| `collecting` | 正在采集公开资料                   | 调用搜索、抓取网页、保存 Evidence、去重和标记来源等级 | `analyzing`、`cancelled`、`failed`               |
| `analyzing`  | 正在从证据中形成结论               | 生成 Claim、平台维度对比、冲突和信息缺口              | `auditing`、`cancelled`、`failed`                |
| `auditing`   | 正在审核结论质量                   | 检查引用、来源冲突、时效、覆盖范围和事实/推断边界     | `collecting`、`completed`、`cancelled`、`failed` |
| `completed`  | 任务成功完成                       | 报告已保存，可读取和展示                              | 终态                                             |
| `failed`     | 任务发生不可恢复错误               | 例如模型服务故障、数据写入失败或未处理异常            | 终态                                             |
| `cancelled`  | 用户主动取消                       | 停止当前 Runner，保留已有事件和部分数据               | 终态                                             |
