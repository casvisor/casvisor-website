---
title: "介绍"
description: "Casvisor是一个开源堡垒机。它让用户在浏览器里通过SSH、RDP、VNC和Telnet访问服务器，也能访问MySQL、PostgreSQL、SQL Server、Oracle、Redis、MongoDB、ClickHouse和达梦数据库，按Casbin权限检查每一次连接，并为每个会话录像。"
---

Casvisor是一个开源堡垒机，也叫跳板机。它放在运维人员和他们要管的系统之间：

- 用户用Casvisor自带的账号登录（可以再加一步身份验证器的动态码），或者通过[Casdoor](https://casdoor.ai)登录，这样你已经配好的单点登录、多因素认证、LDAP和第三方登录在这里同样生效。
- 用户只能看到**权限**允许他们访问的服务器（称为**资产**），并在浏览器标签页里通过SSH、RDP、VNC或Telnet连接，或者在数据库控制台里连MySQL、PostgreSQL、SQL Server、Oracle、Redis、MongoDB、ClickHouse和达梦。用户电脑上和服务器上都不用装任何东西。还没有权限的，可以提**访问申请**。
- SSH也可以经由Casvisor的**SSH网关**，用自己的`ssh`、`scp`、`sftp`或VS Code Remote连接，权限照样生效。
- 服务器的账号由Casvisor自己填入，密码不会到浏览器或SSH客户端里。一个资产可以有多个**系统账号**，Casvisor还能按周期到服务器上改它们的密码。
- 每次连接都是一个**会话**，管理员能在列表里看到、实时旁观和强制断开，并且会被**录像**，可以在浏览器里回放。SSH和Telnet会话里执行的命令、数据库里执行的语句会被记录，并能按**命令规则**拦截；传过的文件和通过接口做的每一次改动都记进**操作日志**；权限被收回时，会话会自己结束。这些都可以导出成CSV或Excel，汇总成可打印、可发邮件的[报表](../audit/reports.md)，或转发到syslog。
- 管理员还能在**补丁**页面扫描服务器上待装的系统更新并安装，在**作业中心**里一次在多台服务器上执行命令、脚本和分发文件。
- Claude Code、Codex等**AI智能体**也能经Casvisor操作服务器、数据库和Kubernetes：用智能体令牌连Casvisor的MCP服务，按签发令牌的用户的权限执行，拿不到密码和密钥，要过命令规则，规则要求批准的就等批准，用户在手机上就能批。见[AI智能体](../assets/ai-agents.md)。

Casvisor是一个Go程序加React前端，采用Apache-2.0许可证，没有企业版。

## 整体结构

```text
  浏览器                      Casvisor                              服务器
+-----------+   HTTPS    +--------------------------+   SSH     +--------------+
| 工作台    |----------->| 登录                     |---------->| Linux        |
| 标签页    | WebSocket  | 权限          (Casbin)   |   RDP     | Windows      |
| 播放器    |            | 会话、录像、             |---------->| 桌面         |
+-----------+            | 命令记录、操作日志       |   VNC     | 网络设备     |
                         | 补丁、作业               |---------->| 数据库       |
+-----------+  SSH 2222  |                          |  Telnet   |              |
| ssh、scp、|----------->| SSH网关                  |---------->|              |
| VS Code   |            |                          |  数据库   |              |
+-----------+            |                          |           |              |
                         |                          |---------->|              |
                         +--------------------------+           +--------------+
                            |                |
                     SQLite或MySQL      recordings/
```

- **所有协议**都由Casvisor用Go直接处理：浏览器通过WebSocket连Casvisor，Casvisor再连服务器。服务器上什么都不用装。
- **SSH网关**是Casvisor里的一个SSH服务端，监听单独的端口。用户用公钥登录它，它替用户建立到资产的SSH连接。
- **MCP服务**（`/api/mcp`）是AI智能体访问SSH、数据库和Kubernetes资产的入口，用智能体令牌代替登录。智能体执行的命令和改的文件和人一样要过权限和命令规则，并记在它自己的会话里。
- **网域网关**经由SSH跳板机或agent，访问Casvisor直接连不进去的网络里的资产，见[网域网关](../assets/network-gateways.md)。
- **登录**用Casvisor自带的账号；配置了Casdoor时改用Casdoor，这时用户和用户组都在Casdoor里。
- 资产和它的系统账号、权限、访问申请、会话、命令记录、SSH公钥、补丁、作业和操作日志存在Casvisor的数据库里，默认是SQLite，也可以用MySQL。录像是`recordings/`下的文件。

## 它解决什么

| 你想 | 看这里 |
| --- | --- |
| 给外包人员一周时间的两台服务器SSH权限，别的都不给 | [权限](../access-control/permissions.md) |
| 让整个运维组能连所有Linux服务器，但只能从办公网连 | [权限](../access-control/permissions.md) |
| 不让人从Windows桌面里往外复制文字或文件 | [权限](../access-control/permissions.md)、[协议](../assets/protocols.md) |
| 用服务器的人拿不到它的root密码，而且每月换一次 | [系统账号与改密](../assets/accounts.md) |
| 让人用自己的`ssh`、`scp`和VS Code Remote，又不把服务器密钥交出去 | [SSH网关](../assets/ssh-gateway.md) |
| 允许往服务器上传文件，但不许往下拿 | [文件传输](../assets/file-transfer.md) |
| 看现在谁连着、他在做什么，并把某个人踢下线 | [会话](../audit/sessions.md) |
| 回放某人上周在服务器上做了什么 | [录像](../audit/recordings.md) |
| 知道服务器上执行过哪些命令，在`rm -rf /`执行之前拦下它 | [命令记录和命令规则](../audit/commands.md) |
| 查出是谁、什么时候改了某条权限 | [操作日志](../audit/operation-logs.md) |
| 有人申请、管理员同意后，给他一个下午的生产环境权限 | [访问申请](../access-control/access-requests.md) |
| 让人不拿密码就能查生产数据库，并拦下`DROP TABLE` | [数据库](../assets/databases.md) |
| 让开发人员用kubectl访问集群，只能在自己的命名空间里，每个请求都有记录 | [Kubernetes](../assets/kubernetes.md) |
| 在一百台服务器上执行同一条命令，或者分发一个文件 | [作业中心](../assets/jobs.md) |
| 让Claude Code不拿SSH密钥就能修服务器，改配置时在手机上批准 | [AI智能体](../assets/ai-agents.md) |
| 把审计记录送进SIEM | [导出与syslog转发](../audit/export.md) |
| 找出每台服务器待装的更新并装上 | [补丁管理](../assets/patches.md) |

## 还没做的

堡垒机可能被期待的几项功能还在[路线图](../more/roadmap.md)上，首先是补全RDP。本手册写的是当前代码里已有的功能，某个设置暂时不起作用的地方会直接说明。

## 下一步

[用Docker跑起来](./quickstart.md)。如果你用Casdoor，之后再[对接它](./casdoor.md)。
