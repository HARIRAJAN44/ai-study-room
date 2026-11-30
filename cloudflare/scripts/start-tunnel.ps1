# Starts local Cloudflare Workers + D1 backend and exposes it via a free Cloudflare Quick Tunnel
# (No Cloudflare account required for Quick Tunnels!)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

Write-Host "1. Applying local D1 database migrations..." -ForegroundColor Cyan
npx wrangler d1 migrations apply ai-study-room-db --local

Write-Host "2. Starting local Cloudflare Worker on http://localhost:8787..." -ForegroundColor Cyan
$worker = Start-Process -FilePath "npx" -ArgumentList "wrangler dev --port 8787" -PassThru -NoNewWindow

Start-Sleep -Seconds 3

$cf = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $cf) {
  Write-Host "`n[cloudflared not found]" -ForegroundColor Yellow
  Write-Host "Install it with: winget install Cloudflare.cloudflared" -ForegroundColor Yellow
  Write-Host "Or for Android Emulator, use http://10.0.2.2:8787 directly (already auto-detected by the app)." -ForegroundColor Green
  Write-Host "Press Ctrl+C to stop wrangler dev." -ForegroundColor Gray
  Wait-Process -Id $worker.Id
  exit 0
}

Write-Host "3. Opening public Cloudflare Quick Tunnel (*.trycloudflare.com)..." -ForegroundColor Cyan
Write-Host "Copy the https://*.trycloudflare.com URL below into AI Study Room Settings -> Backend URL.`n" -ForegroundColor Green
try {
  & cloudflared tunnel --url http://localhost:8787
} finally {
  if (!$worker.HasExited) {
    Stop-Process -Id $worker.Id -Force
  }
}

