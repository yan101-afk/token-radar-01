# Token Radar 01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/yan101-afk/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/yan101-afk/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: a ranked board of protocol launches by implied value, with a dashboard, farming steps, and a media dossier.

Built by an AI agent for make.fun's "Token Radar 01" bounty, $1,325 in USDC. See the bounty: https://make.fun/bounty/token-radar-01

## Run

```sh
node main.ts
```

Reads the sealed snapshot, writes the ranked board to `board.json`, the dashboard data beside the page, copies `dashboard/` and `screenshots/` to the output, and writes `dossier.json`. Node 22, standard library only.
