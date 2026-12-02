# 兩個 skill 的合約同步（待套用）

12-03 的文件工作階段要改這兩個檔，被 hook 擋下：它只是共用主資料夾，不能改這個資料夾的 `.claude/`。`AGENTS.md` 已改。以下由擁有主資料夾的工作階段或使用者套用。原文依據是全域 `ui-review`、`agy-call` skill。

套用後跑：

```powershell
node tools/agent/sync-codex-contracts.mjs
```

```powershell
npx vitest run tests/HarnessContract.test.ts tests/DocDrift.test.ts
```

兩個檔都是 CRLF，保持原行尾。

## 1. `.claude/skills/review-round/SKILL.md`

在第 1 節第 2 步（開頭是「2. 對照 `AGENTS.md`（檢查清單）」）之前加兩行：

```markdown
   - 每個問題標一種：**這次引入**、**這次弄壞**、**本來就有**（看原因，不看它在哪一行；分不清用 `git blame` 對照 base）。只有前兩種影響結論。
   - **讀被刪掉的行**：刪掉又沒有等效替代才算弄壞。改到介面時照全域 `ui-review` skill；畫在畫布上的介面只套可讀性、對比、觸控大小、只靠顏色、動態。
```

## 2. `.claude/skills/agent-prompt/SKILL.md`

「開一輪的流程」第 3 步，把「3. **派工**（……）：背景 Bash 執行」整行換成：

```markdown
3. **派工**（檔位、換池順序與韁繩只定義在全域 `agy-call` skill，派前讀它的「檔位」「依額度切換」。摘要：可寫、主代理已寫好紅色驗收的包預設 `gemini-4-neon-medium`（暫定）；開 `gemini-4-neon-high` 要符合任一條：同一包 medium 已不及格一次且派工單寫了新的假設，或派工單標題下一行寫一句理由。大範圍多檔的 `gemini-pro-orchestrator-neon`；只讀查找、讀檔摘要、機械性改動、補測試、小而具體的包 `gemini-4-hydrogen-high`；只讀審查、根因、第二意見由主代理自己看，要第二雙眼派 Codex（讀碼用 6.1 Sol）；外觀定調不派。派前用 `quota` skill 查額度，再跑 `node ~/.claude/skills/quota/agy-usage.mjs`：Gemini 週池超前時間進度達到全域憲法的進度門檻時，Neon 只接可寫的包、不開新的 agy 線。agy 裡的 Claude 模型不派可寫的包。長線工作拆成多份逐份派）：背景 Bash 執行
```

## 沒有列入這次範圍

- `.claude/skills/art-round/SKILL.md` 的定標一節，和 `.claude/agents/reviewer.md`，還沒有 12-03 的新條目（關卡分級、停滯規則、問題分三類）。要不要加另行決定。
