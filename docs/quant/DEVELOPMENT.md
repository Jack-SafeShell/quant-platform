# 本地开发与验证

后续已接入历史回测模块。量化依赖和配置均在 `yudao-server` 生效，详见 [BACKTEST](BACKTEST.md)；最新验证与阻塞以 [HANDOFF](HANDOFF.md) 为准。本文列出本地操作步骤；标注为 2026-09-27 的数值、进程和验证结果仅为初始化历史证据，不代表当前环境状态。

根目录 `D:\0000\quant-platform`；前端 `yudao-ui\yudao-ui-admin-vue3`。初始化基线验证日期为 2026-09-27（Asia/Shanghai）。仅修改当前终端环境，不写系统环境变量。

## Java 与后端

```powershell
$env:JAVA_HOME='C:\Users\Jack\.jdks\corretto-25.0.4'
$env:Path="$env:JAVA_HOME\bin;$env:Path"
java -version
mvn -version
mvn -pl yudao-server -am '-Dtest=cn/iocoder/yudao/module/quant/**/*Test,QuantMonolithConfigurationTest' '-Dsurefire.failIfNoSpecifiedTests=false' test
mvn -pl yudao-server -am -DskipTests package
python script/quant/verify_monolith.py
```

从仓库根目录打包即可生成 `yudao-server/target/yudao-server.jar`。校验脚本只读检查单体入口和内嵌的 infra、system、quant 模块类路径，不连接数据库或启动服务。启动前按 [SECURITY](SECURITY.md) 核对环境和执行开关。单体仍使用 `java -jar yudao-server/target/yudao-server.jar`。

infra 和 system 模块的主产物是单体使用的普通 JAR，额外生成的 `*-exec.jar` 供各自 Dockerfile 和独立启动使用。单体及这两个模块在 package 时强制重新创建 JAR，防止增量打包沿用旧的可执行包。无需先向本地 Maven 仓库安装模块。

本机使用 Java 25 编译和运行。仓库内单体、infra 和 system 的 Dockerfile 仍以 Java 21 为基础镜像，无法直接运行本次 Java 25 字节码。容器部署前需另行对齐运行时版本并验证镜像。

2026-09-27 基线实测 Java/Maven 均使用 Corretto 25.0.4，Maven 3.9.9。上述构建 BUILD SUCCESS（约 68 秒）；跳过测试执行，不能据此声称测试或应用启动通过。产物 `yudao-server/target/yudao-server.jar`。存在 Jansi/Unsafe、注解处理和 MapStruct 等警告，未修改框架代码。

单体入口 `cn.iocoder.yudao.server.YudaoServerApplication`，默认 profile=local、端口 48080，Nacos discovery/config 禁用。2026-09-27 基线验证未启动后端，未验证登录、业务 schema 或端到端 API；启动前核查定时任务、外部服务和本地配置。本地 slave 示例仍指向另一数据库，不要对其执行测试。

## 前端

2026-09-27 基线实测 Node v22.23.2、pnpm 12.6.0。package.json 要求 Node >=20.19.0 / pnpm >=8.6.0，优先于 README 的旧要求。pnpm-lock.yaml 格式 9.0，现有 pnpm-workspace.yaml 的 allowBuilds 策略保持原样。

```powershell
Set-Location 'D:\0000\quant-platform\yudao-ui\yudao-ui-admin-vue3'
pnpm install --frozen-lockfile
pnpm run types:generate
pnpm run ts:check
node --experimental-strip-types --test test/assessmentWindows.test.mjs
pnpm run lint
pnpm run build:local
# 需要开发服务时：
pnpm run dev --host 127.0.0.1
```

2026-09-27 基线安装及 build:local 成功（9208 模块，约 47 秒），产物 dist。旧 CSS `*zoom` 语法产生压缩警告，不阻止构建。类型检查结果见 HANDOFF，构建成功不代表类型检查成功。

`build/vite/index.ts` 的自动导入插件仅在开发模式生成 `src/types/auto-imports.d.ts` 和 `auto-components.d.ts`；这些是忽略的生成文件。新工作区先执行 `pnpm run types:generate` 再查类型。该脚本使用开发模式插件逐个转换 Vue 文件，不监听端口，关闭依赖自动发现；生产 build 不生成声明。2026-09-27 基线验证使用临时 Vite 开发模式 API 生成后停止了该次进程，未保留开发服务器；依赖 source map 有非阻塞警告。

## 专属 Redis

2026-09-27 基线使用 Docker Engine 26.1.4、Compose v2.27.1-desktop.1。根目录独立配置 `compose.quant-local.yaml` 使用 Redis 7.4 Alpine、AOF、专属命名卷、健康检查及 127.0.0.1 绑定。

```powershell
docker compose -f compose.quant-local.yaml -p quant-platform config --quiet
docker compose -f compose.quant-local.yaml -p quant-platform up -d --wait redis
docker exec quant-platform-redis redis-cli ping
docker inspect quant-platform-redis --format '{{.State.Health.Status}}'
```

2026-09-27 基线验证返回 healthy / PONG，6379 可用。后端原配置 127.0.0.1:6379，无需修改。如冲突先检查 `Get-NetTCPConnection -State Listen -LocalPort 6379` 和 `docker ps`；选择空闲备用端口设置 `$env:QUANT_REDIS_PORT='16379'`，同时通过当前进程 `SPRING_DATA_REDIS_PORT` 覆盖后端端口。不要停止未知服务、使用 --remove-orphans 或删除持久卷。镜像采用版本线标签，后续更新需验证，不假定标签永远对应相同镜像。

## MySQL 只读验证

RDS `rm-wz92g1um13bcrw3muro.mysql.rds.aliyuncs.com:3306`，仅 `quant-platform`。凭据从本机 application-local.yaml 的 master 读取，不输出、不放命令参数。

```powershell
Test-NetConnection rm-wz92g1um13bcrw3muro.mysql.rds.aliyuncs.com -Port 3306
```

使用可信 SQL 客户端连接指定数据库，执行：

```sql
START TRANSACTION READ ONLY;
SELECT 1, DATABASE(), VERSION();
ROLLBACK;
```

2026-09-27 基线验证用本机 Python/PyYAML/PyMySQL 内存读取配置并执行上述查询，返回 `(1, quant-platform, 8.0.36)`。配置是多文档 YAML，需 safe_load_all；未安装新 Python 依赖。没有建表、迁移或写入测试数据。数据库失败时先区分 DNS/TCP、白名单、认证和库权限；不要通过操作其他库排障。

## 日志与 Git

2026-09-27 基线验证完整日志保存在 `%TEMP%\quant-platform-baseline`（backend.log、frontend-install.log、frontend-build.log、frontend-types.log、frontend-types-after.log、frontend-generate.log），不提交。该目录另存用户文件初始哈希和暂存区快照，仅用于本机核对，不应上传。

根 .gitignore 补充依赖、Python 缓存、运行数据、回测结果、运行时数据库及本地覆盖配置；现有 target/dist/log 规则保留。已跟踪 application-local.yaml 和当时已暂存的 .env.local 不受 ignore 保护，提交前需要单独审阅；2026-09-27 基线验证没有取消跟踪、改索引或清理用户文件。

## 持续集成

`.github/workflows/maven.yml` 对 `main` 推送及目标为 `main` 的 PR 执行检查。后端使用 Corretto 25，运行量化单元测试与单体配置测试，再打包并检查单体内嵌模块的类路径。真实 MySQL、Docker 和固定镜像烟测保留环境变量门禁，CI 不设置这些开关。前端使用 Node 22.23.2 / pnpm 12.6.0，冻结安装后生成声明，再执行类型检查、候选评估明细测试、全量 lint（ESLint、Stylelint、Prettier）和本地模式构建。CI 不部署、不启动交易服务。

Action 配置参考 [setup-java](https://github.com/actions/setup-java)、[setup-node](https://github.com/actions/setup-node) 与 [pnpm/action-setup](https://github.com/pnpm/action-setup) 官方说明。远端 CI 结果须以实际工作流运行为准，本地检查不能替代远端证据。

2026-11-05 的独立维护已修复此前 174 个 Stylelint 错误及 48 个文件的格式问题，全量 `pnpm run lint` 通过，已纳入 CI 门禁；规则和忽略列表保持不变。自动生成的 auto-imports.d.ts 仍有一条不阻塞检查的 ESLint 警告，不手改生成文件。

2026-11-15 已将锁文件中的 159 个旧镜像 tarball 地址迁移到官方 npm registry，所有依赖版本、依赖图及完整性摘要保持原样。迁移通过 pnpm 官方锁文件写入库生成，没有修改校验策略或在项目留下临时 pnpmfile 钩子。新工作区继续执行 `pnpm install --frozen-lockfile`；Windows 空依赖仓库安装、声明生成、类型检查与构建已经验证，Linux 与远端 CI 必须分别执行后记录，不能用 Windows 结果替代。

2026-12-23 在本机隔离 Linux 容器中复验通过，包含空缓存冻结安装、声明生成、类型检查、全量 lint、前端构建及后端测试与打包。锁文件的 1,141 项供应链校验全部通过。快照排除了环境文件和无关应用配置，后端临时处理了首次依赖下载的 TLS 握手失败。具体范围见 [HANDOFF](HANDOFF.md#待提交改动与-linux-ci-复验2026-12-23)。同日推送后，[GitHub Actions](https://github.com/Jack-SafeShell/quant-platform/actions/runs/51366419966) 对 `83eeae295` 的前后端任务均通过。
