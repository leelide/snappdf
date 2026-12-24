param(
  [string]$CommitMessage = ""
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SnapPDF 一鍵同步與打包更新工具" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Close running SnapPDF desktop instances to avoid file locks in release/
$running = Get-Process -ErrorAction SilentlyContinue | Where-Object {
  $_.ProcessName -match '^SnapPDF'
}
if ($running) {
  Write-Host "[1/4] 偵測到執行中的 SnapPDF 桌面版，正在關閉..." -ForegroundColor Yellow
  $running | Stop-Process -Force
  Start-Sleep -Seconds 1
} else {
  Write-Host "[1/4] 檢查執行中程序：無需關閉" -ForegroundColor DarkGray
}

# 2. Check & push Git changes if any (syncs GitHub + triggers GitHub Pages PWA deploy)
Write-Host "[2/4] 檢查 Git 變更並同步至 GitHub..." -ForegroundColor Yellow
$dirty = git status --porcelain
if ($dirty) {
  git add -A
  if (-not $CommitMessage) {
    $CommitMessage = "Update SnapPDF ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))"
  }
  git commit -m $CommitMessage
  if ($LASTEXITCODE -ne 0) { throw "Git commit 失敗" }
}

git pull --rebase origin main
if ($LASTEXITCODE -ne 0) { throw "Git pull --rebase 失敗，請先檢查衝突" }

git push origin main
if ($LASTEXITCODE -ne 0) { throw "Git push 失敗，請確認網路或 GitHub 認證" }

# 3. Build web/PWA dist + Windows Electron portable & unpacked executables
Write-Host "[3/4] 正在建置網頁版並重新打包 Windows EXE（約 15-40 秒）..." -ForegroundColor Yellow
npm.cmd run electron:build
if ($LASTEXITCODE -ne 0) { throw "electron:build 失敗" }

# 4. Summary
Write-Host ""
Write-Host "[4/4] 全部更新完成！" -ForegroundColor Green
Write-Host "  - GitHub / PWA 線上版：https://leelide.github.io/snappdf/（Actions 約 1 分鐘完成部署）"
Write-Host "    → 桌面 Chrome PWA 捷徑開啟後按 Ctrl + Shift + R 即可套用最新快取"
Write-Host "  - Windows 免安裝版：$ProjectRoot\release\SnapPDF 1.0.0.exe"
Write-Host "  - Windows 解壓執行版：$ProjectRoot\release\win-unpacked\SnapPDF.exe"
Write-Host ""
