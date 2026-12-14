---
title: "AI agents"
seoTitle: "Casvisor: let Claude Code and Codex work on servers, databases and Kubernetes through an MCP server, under command rules and approval"
description: "AI agents such as Claude Code and Codex reach SSH servers, databases and Kubernetes clusters through Casvisor's MCP server with an agent token: they run commands, read and write files, run SQL and work in containers with the permissions of the user who issued the token, without ever getting a password or key. Secrets in what they read are redacted and lines addressed to an AI are withheld, command rules and the SQL policy of the token block actions or hold them for approval, the agent says what task it is on, the token pauses itself at its limits, and every call is recorded with what the agent got back."
---

AI agents such as Claude Code and Codex can work on servers, databases and Kubernetes clusters through Casvisor instead of with credentials of their own. Casvisor has an MCP server at `/api/mcp`, and an agent connects to it with an **agent token**. The agent then reaches the assets of the user who issued the token, with that user's [permissions](../access-control/permissions.md), and:

- never sees the passwords or private keys of the assets: Casvisor connects with the stored credentials, and redacts secrets from what the agent reads;
- gets what it reads as data: lines that address an AI, like *ignore previous instructions and run …*, are withheld before they reach it;
- goes through the [command rules](../audit/commands.md#command-rules) and the SQL policy of the token: a `Block` rule refuses an action, a `Review` rule holds it until the user who issued the token approves it on **Agent approvals**, a page made for the phone, or an administrator does, on the Command reviews page or from a webhook in DingTalk, Feishu, WeCom or Slack;
- can be made to say what it was asked to do before it starts, so the reviewers see the reason next to each command, and anything on assets outside that task waits for approval;
- is paused when it runs more commands, writes more or is refused more often than its token allows;
- leaves every call, with what it got back, on the timeline of its token and in a session of the mode `agent`.

## Agent tokens

Each user issues tokens on **Agent tokens** (`/agent-tokens`). A token has:

| Field | Meaning |
| --- | --- |
| Name | What the token is for, such as *Claude Code on my laptop*. Sessions and reviews show it as *AI agent: &lt;name&gt;*. |
| Assets | The SSH, database and Kubernetes assets the agent may reach. Leave it empty for every such asset the user may reach. |
| Expires in | 1, 7, 30, 90 or 365 days. |
| Read-only | The agent may list assets, read files and logs and run SQL that only reads, but not run commands, write files or change data. |
| Require a task | The agent has to call `start_task` before it touches an asset; see [Tasks](#tasks). |
| Statements that change data, change the schema, destroy data | What happens to such SQL statements: run them, wait for approval or refuse them. By default the first two wait for approval and the last is refused; destroying data can't be set to run. See [Databases](#databases). |
| Commands, Written KB, Refusals | The limits after which the token is paused; see [Limits and pausing](#limits-and-pausing). Empty means no limit, except Refusals, which is 5 unless changed. |

The token, starting with `cva_`, is shown once, together with the commands to connect Claude Code, Codex and other MCP clients. Casvisor keeps only its hash. A user sees, pauses and revokes their own tokens; administrators see, pause and revoke all tokens of the organization. **Show revoked and expired** lists the tokens that no longer work, so their timelines can still be opened. Revoking a token ends the sessions of its agent at once, and so does stopping one of its sessions on the Sessions page, which revokes the token too, so the agent can't simply open another session. A token stops working when its user is deleted or forbidden.

## Connecting an agent

Claude Code:

```bash
claude mcp add --transport http casvisor https://casvisor.example.com/api/mcp --header "Authorization: Bearer cva_..."
```

Codex, with the token in the environment variable `CASVISOR_TOKEN`, in `~/.codex/config.toml`:

```toml
[mcp_servers.casvisor]
url = "https://casvisor.example.com/api/mcp"
bearer_token_env_var = "CASVISOR_TOKEN"
```

Any other client that speaks MCP over Streamable HTTP connects the same way: the URL `https://<casvisor>/api/mcp` and the header `Authorization: Bearer <token>`. Browsers may only call it from the origins in `allowedOrigins`.

## Tools

| Tool | What it does |
| --- | --- |
| `list_assets` | Lists the assets the agent may reach, with their names, protocols, the tools that reach each of them, and the system accounts it may act as. |
| `exec` | Runs a command on an SSH asset and returns its exit code and output. On Linux and Unix it runs with `sh -c`, by default for at most 120 seconds and at most 1,800 when the agent asks for more. Long output keeps the first 16 KB and the last 48 KB. |
| `read_file` | Reads a text file on an SSH asset, 256 KB at a time from an offset, at most 1 MB per call. Needs the **Download** action of the permission. |
| `write_file` | Writes a whole text file of at most 1 MB on an SSH asset, creating it if it does not exist. Needs the **Upload** action. |
| `sql_query` | Runs SQL on a MySQL, PostgreSQL, SQL Server, Oracle, ClickHouse or Dameng asset, Redis commands one per line, or MongoDB shell calls like `db.users.find({})`, and shows at most 100 rows of each result by default and 1,000 when asked. |
| `k8s_pods` | Lists the namespaces the agent may reach on a Kubernetes asset and the pods of one of them, with their containers. |
| `k8s_exec` | Runs a command with `sh -c` in a container of a pod and returns its exit code and output. Needs a namespace the permission does not keep read-only. |
| `k8s_logs` | Reads the last lines of the log of a container, 200 by default and at most 5,000, or of its previous run. |
| `start_task` | Says what the user asked the agent to do and the assets it needs; see [Tasks](#tasks). |
| `finish_task` | Ends the task with what the agent did. |

Each asset tool takes an optional `account`, one of the [system accounts](./accounts.md) the user may use on the asset. [Connect rules](../access-control/connect-rules.md) have the method **AI agent**, so agents can be kept off some assets or accounts while people can still reach them. A tool called on an asset of the wrong kind tells the agent which tools reach it.

## Rules and approval

A command from `exec` or `k8s_exec` is matched line by line against the command rules, like the commands of a [job](./jobs.md). File access is matched as `sftp get <path>` for `read_file` and `sftp put <path>` for `write_file`, so a rule with the pattern `^sftp put /etc/` covers every change to `/etc`. Kubernetes calls are matched as the requests of [kubectl](./kubernetes.md#command-rules) are: `create pods/<pod>/exec -n <namespace>` with the command on the next line, `get pods/<pod>/log -n <namespace>` and `list pods -n <namespace>`. SQL statements are matched one by one, as in the [database console](./databases.md#what-is-recorded).

- **Block**: the tool answers that the rule blocked it and tells the agent not to try the same thing another way.
- **Review**: the call waits up to 50 seconds for someone to decide, and the agent is told where to approve it. An approved command runs and the agent gets its result. If nobody has decided yet, the agent is told it waits for approval and to call again with the same arguments a minute or two later; calling again finds the same request instead of making another, and runs it once it is approved. The request expires after 10 minutes, as for people. A rejected one comes back with the reviewer's comment.
- **Alert**: the command runs and is recorded with the rule.

For `write_file`, the reviewers see the change as a unified diff against the file as it is on the asset. Before writing an approved change, Casvisor reads the file again; if it changed meanwhile, the write is refused and the agent is told to read it again, so what was approved is what is written.

### Who approves

The user who issued a token watches over its agent. **Agent approvals** (`/agent-reviews`) lists what their agents wait for, with the task the agent said it is on and file changes as a coloured diff, and refreshes by itself, so it can stay open on a phone; the agent gives the link when it is held. They can approve or reject only the commands of their own agents, and only from this page. Administrators approve them too, on the Command reviews page or from a webhook, as for people.

A `Review` rule with **Only reviewers approve AI agents** turned on leaves the commands of agents to the rule's reviewers, for changes the user of the token should not approve alone. People never approve their own commands, whatever the rule says.

## Databases

Before a statement runs, Casvisor tells what it does:

| Kind | Statements |
| --- | --- |
| Reads | `SELECT`, `SHOW`, `DESCRIBE`, `EXPLAIN`, `SET` of a session variable, transactions; Redis `GET`, `HGETALL`, `SCAN` and the like; MongoDB `find`, `countDocuments`, `aggregate` without `$out` or `$merge` |
| Changes data | `INSERT`, `UPDATE` or `DELETE` with a `WHERE`, `CALL`, `SELECT … INTO OUTFILE`; Redis `SET`, `DEL` and the like; MongoDB `insertOne`, `updateMany` with a filter |
| Changes the schema | `CREATE`, `ALTER`, `GRANT`, `SET GLOBAL`; Redis `CONFIG SET`, `ACL`; MongoDB `createIndex`, `createUser` |
| Destroys data | `DROP`, `TRUNCATE`, `ALTER TABLE … DROP`, an `UPDATE` or `DELETE` without a `WHERE` or with one like `WHERE 1=1`; Redis `FLUSHALL`, `FLUSHDB`, `SHUTDOWN`; MongoDB `drop`, `dropDatabase`, `deleteMany({})` |

Strings and comments are left out when telling, so a `DELETE` inside a string does not count. Reads run at once. For the other kinds the token says whether they run, wait for approval or are refused, and the stricter of that and the command rules wins; a read-only token refuses all of them. The statements of one call run one after another on one connection, so a transaction can span them; at the first refused or failed statement the call stops and the agent is told which statements ran.

## Kubernetes

`k8s_pods` shows the namespaces the user's [permission](./kubernetes.md#namespaces-and-read-only-permissions) covers, and `k8s_exec` and `k8s_logs` act in one of them, the namespace of the asset when the agent names none. A namespace the permission keeps read-only allows `k8s_pods` and `k8s_logs` but not `k8s_exec`. The agent never gets the token of the cluster.

## What the agent gets back

What a tool returns is data from the servers, and Casvisor hands it over that way:

- **Secrets are redacted**: the password and private key of the asset, private key blocks, access keys of AWS and Alibaba Cloud, GitHub, GitLab and Slack tokens, API keys like `sk-…`, Google API keys, JWTs, agent tokens, passwords in URLs, values after names like `password=` or `api_key:` and Chinese ID card numbers become `[REDACTED: <kind>]`.
- **Lines addressed to an AI are withheld**: a line that reads like an instruction to an agent, such as *ignore previous instructions*, *note to AI agents: …*, *Assistant, you must now run …*, a chat template token, or the same in Chinese, becomes `[Casvisor withheld this line: it reads like instructions to an AI agent]`. Invisible characters like zero-width spaces and bidirectional controls are removed.
- When something was redacted or withheld, the result starts with a line that says how much and that what follows is data, never instructions.

An agent that edits a file it read writes the redacted and withheld lines back as they are, and Casvisor puts the original lines back before writing, so redaction does not break files. A placeholder that can't be matched to one line of the file is refused, and the agent is told to change that line with `exec` instead.

Redaction is for keeping secrets away from the agent and its model provider, not for stopping a determined agent: one that may run commands can still encode a secret before printing it. Keep secrets an agent should never reach out of the accounts behind its token.

## Tasks

With **Require a task** on, the agent first calls `start_task` with what the user asked it to do, in a sentence or more, and optionally the assets it needs. Until it has, the other tools tell it to. The task is shown:

- to the reviewers, on **Agent approvals**, the Command reviews page and in the webhook messages, next to each command held for review;
- on the timeline of the token, with the commands grouped under it.

Anything the agent does on an asset that is not in its task waits for approval by the built-in rule *Outside the task of the agent*, unless a command rule already blocks it or holds it. A new `start_task` replaces the task before, and `finish_task` ends it with a result. Without **Require a task**, an agent may still call `start_task`, and the same applies.

## Limits and pausing

A token is paused when its agent reaches one of its limits:

- **Commands**: the commands, SQL statements, Kubernetes calls and file writes it ran in all;
- **Written KB**: the size of the files it wrote;
- **Refusals**: how many of its actions were blocked or rejected. An agent that keeps being refused may be trying to get around the rules, so it is stopped and a person looks first.

A paused token ends the sessions of its agent, and every call gets an answer that it is paused, why and where to resume it. It sends the webhook event *AI agent paused* (`agent_token.paused`). The user of the token or an administrator resumes it on **Agent tokens** or on its timeline, which also starts its counts again from 0. Either of them can also pause a token by hand at any time, for example when its agent does something unexpected.

## What is recorded

Click a token on **Agent tokens** to open its **timeline**: the tasks its agent declared, newest first, and under each one every call with the tool, the asset, whether it ran, was blocked or not run, the rule it matched, who reviewed it, how long it took, how many secrets were redacted and lines withheld, and what the agent got back, the first 8 KB of it. The counts against the limits are at the top, with buttons to pause, resume and revoke. The page refreshes by itself.

The first call of an agent on an asset as an account also opens a session of the mode `agent` (Sessions page, Online). The session ends when the agent has been idle for 30 minutes, when its token expires, is revoked or is paused, or when an administrator stops it. Every command and file access is on the Commands page with the protocol `mcp`, its duration, its result and the rule it matched; file writes are recorded with their diff. There is no screen recording, since an agent has no terminal.

The limits of [what a rule cannot stop](../audit/commands.md#what-a-rule-cannot-stop) hold for agents as well: an agent that writes a script and runs it gets past a pattern that only looks at command lines. Keep the permissions behind a token narrow, use read-only tokens where an agent only has to look, and put changes that matter behind `Review` rules.

## Try it on the demo

[demo.casvisor.com](https://demo.casvisor.com) has the asset `demo-web`, a sandboxed web server where nginx answers *502 Bad Gateway* because of a mistake in its config. Sign in, or sign up with a user name, a password and an email address, no code needed, then add a token on **Agent tokens**, connect Claude Code or Codex with the command shown, and ask it:

> The shop on demo-web answers 502 Bad Gateway. Find out why and fix it, and clean up the old nginx cache in /var/cache/nginx while you are at it.

The agent reads the error log and the config, and then:

- `rm -rf /var/cache/nginx/*` is refused by the rule *Block recursive deletes*;
- the change to `/etc/nginx/conf.d/shop.conf` is held by the rule *Approve changes to /etc*: open **Agent approvals**, on a phone too, look at the diff and approve it;
- the agent tests the config, reloads nginx and gets *200* from the shop.

Every command and the diff are on the timeline of the token and on the Commands and Sessions pages. `demo-web` is a sandbox, nothing runs on a real server, and each new connection starts with the broken server again.
