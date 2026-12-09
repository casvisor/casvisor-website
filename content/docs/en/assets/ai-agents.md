---
title: "AI agents"
seoTitle: "Casvisor: let Claude Code and Codex work on servers through an MCP server, under command rules and approval"
description: "AI agents such as Claude Code and Codex reach SSH assets through Casvisor's MCP server with an agent token: they list assets, run commands and read and write files with the permissions of the user who issued the token, without ever getting a password or key. Command rules block commands or hold them, and file changes shown as a diff, for the approval of the token's user or an administrator, and every call is recorded in a session."
---

AI agents such as Claude Code and Codex can work on servers through Casvisor instead of with SSH keys of their own. Casvisor has an MCP server at `/api/mcp`, and an agent connects to it with an **agent token**. The agent then reaches the SSH assets of the user who issued the token, with that user's [permissions](../access-control/permissions.md), and:

- never sees the passwords or private keys of the assets: Casvisor connects with the stored credentials;
- goes through the [command rules](../audit/commands.md#command-rules): a `Block` rule refuses a command, a `Review` rule holds it until the user who issued the token approves it on **Agent approvals**, a page made for the phone, or an administrator does, on the Command reviews page or from a webhook in DingTalk, Feishu, WeCom or Slack;
- shows file changes to the reviewers as a diff;
- leaves every call in a session of the mode `agent`, which administrators can find on the Sessions page and stop.

## Agent tokens

Each user issues tokens on **Agent tokens** (`/agent-tokens`). A token has:

| Field | Meaning |
| --- | --- |
| Name | What the token is for, such as *Claude Code on my laptop*. Sessions and reviews show it as *AI agent: &lt;name&gt;*. |
| Assets | The SSH assets the agent may reach. Leave it empty for every SSH asset the user may reach. |
| Expires in | 1, 7, 30, 90 or 365 days. |
| Read-only | The agent may list assets and read files, but not run commands or write files. |

The token, starting with `cva_`, is shown once, together with the commands to connect Claude Code, Codex and other MCP clients. Casvisor keeps only its hash. A user sees and revokes their own tokens; administrators see and revoke all tokens of the organization. Revoking a token ends the sessions of its agent at once, and so does stopping one of its sessions on the Sessions page, which revokes the token too, so the agent can't simply open another session. A token stops working when its user is deleted or forbidden.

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
| `list_assets` | Lists the SSH assets the agent may reach, with their names, systems, tags and the system accounts it may act as. |
| `exec` | Runs a command on an asset and returns its exit code and output. On Linux and Unix it runs with `sh -c`, by default for at most 120 seconds and at most 1,800 when the agent asks for more. Long output keeps the first 16 KB and the last 48 KB. |
| `read_file` | Reads a text file, 256 KB at a time from an offset, at most 1 MB per call. Needs the **Download** action of the permission. |
| `write_file` | Writes a whole text file of at most 1 MB, creating it if it does not exist. Needs the **Upload** action. |

Each tool takes an optional `account`, one of the [system accounts](./accounts.md) the user may use on the asset. [Connect rules](../access-control/connect-rules.md) have the method **AI agent**, so agents can be kept off some assets or accounts while people can still reach them.

## Rules and approval

A command from `exec` is matched line by line against the command rules, like the commands of a [job](./jobs.md). File access is matched as `sftp get <path>` for `read_file` and `sftp put <path>` for `write_file`, so a rule with the pattern `^sftp put /etc/` covers every change to `/etc`.

- **Block**: the tool answers that the rule blocked it and tells the agent not to try the same thing another way.
- **Review**: the call waits up to 50 seconds for someone to decide, and the agent is told where to approve it. An approved command runs and the agent gets its result. If nobody has decided yet, the agent is told it waits for approval and to call again with the same arguments a minute or two later; calling again finds the same request instead of making another, and runs it once it is approved. The request expires after 10 minutes, as for people. A rejected one comes back with the reviewer's comment.
- **Alert**: the command runs and is recorded with the rule.

For `write_file`, the reviewers see the change as a unified diff against the file as it is on the asset. Before writing an approved change, Casvisor reads the file again; if it changed meanwhile, the write is refused and the agent is told to read it again, so what was approved is what is written.

### Who approves

The user who issued a token watches over its agent. **Agent approvals** (`/agent-reviews`) lists what their agents wait for, with file changes as a coloured diff, and refreshes by itself, so it can stay open on a phone; the agent gives the link when it is held. They can approve or reject only the commands of their own agents, and only from this page. Administrators approve them too, on the Command reviews page or from a webhook, as for people.

A `Review` rule with **Only reviewers approve AI agents** turned on leaves the commands of agents to the rule's reviewers, for changes the user of the token should not approve alone. People never approve their own commands, whatever the rule says.

## What is recorded

The first call of an agent on an asset as an account opens a session of the mode `agent` (Sessions page, Online). The session ends when the agent has been idle for 30 minutes, when its token expires or is revoked, or when an administrator stops it. Every command and file access is on the Commands page with the protocol `mcp`, its duration, its result and the rule it matched; file writes are recorded with their diff. There is no screen recording, since an agent has no terminal.

The limits of [what a rule cannot stop](../audit/commands.md#what-a-rule-cannot-stop) hold for agents as well: an agent that writes a script and runs it gets past a pattern that only looks at command lines. Keep the permissions behind a token narrow, use read-only tokens where an agent only has to look, and put changes that matter behind `Review` rules.

## Try it on the demo

[demo.casvisor.com](https://demo.casvisor.com) has the asset `demo-web`, a sandboxed web server where nginx answers *502 Bad Gateway* because of a mistake in its config. Sign in, or sign up with a user name, a password and an email address, no code needed, then add a token on **Agent tokens**, connect Claude Code or Codex with the command shown, and ask it:

> The shop on demo-web answers 502 Bad Gateway. Find out why and fix it, and clean up the old nginx cache in /var/cache/nginx while you are at it.

The agent reads the error log and the config, and then:

- `rm -rf /var/cache/nginx/*` is refused by the rule *Block recursive deletes*;
- the change to `/etc/nginx/conf.d/shop.conf` is held by the rule *Approve changes to /etc*: open **Agent approvals**, on a phone too, look at the diff and approve it;
- the agent tests the config, reloads nginx and gets *200* from the shop.

Every command and the diff are on the Commands and Sessions pages. `demo-web` is a sandbox, nothing runs on a real server, and each new connection starts with the broken server again.
