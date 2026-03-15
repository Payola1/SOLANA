param(
    [Parameter(Mandatory=$true)]
    [string]$Domain,

    [Parameter(Mandatory=$false)]
    [ValidateSet("sol-finder", "fabric")]
    [string]$Template = "sol-finder"
)

# Template paths
$templates = @{
    "sol-finder" = "c:\Users\HP\Desktop\solana-drainer\frontend"
    "fabric"     = "c:\Users\HP\Desktop\discord work\fabric-clone"
}
$frontendDir = $templates[$Template]

# Verify template exists
if (-not (Test-Path "$frontendDir\package.json")) {
    Write-Host "ERROR: Template '$Template' not found at $frontendDir" -ForegroundColor Red
    exit 1
}

# Ensure https:// prefix, strip trailing slash
if ($Domain -notmatch "^https?://") { $Domain = "https://$Domain" }
$Domain = $Domain.TrimEnd("/")

Write-Host "`n=== Setting tunnel domain to: $Domain ===" -ForegroundColor Cyan
Write-Host "=== Template: $Template ($frontendDir) ===" -ForegroundColor Cyan

# 1. Update frontend .env
$feEnv = "$frontendDir\.env"
$feContent = Get-Content $feEnv -Raw
$feContent = $feContent -replace 'VITE_API_URL=.*', "VITE_API_URL=$Domain"
$feContent = $feContent -replace 'VITE_POPUP_DOMAIN=.*', "VITE_POPUP_DOMAIN=$Domain"
Set-Content $feEnv $feContent -NoNewline
Write-Host "[1/6] Frontend .env updated ($Template)" -ForegroundColor Green

# 2. Update backend .env
$beEnv = "c:\Users\HP\Desktop\solana-drainer\backend\.env"
$beContent = Get-Content $beEnv -Raw
$beContent = $beContent -replace 'POPUP_DOMAIN=.*', "POPUP_DOMAIN=$Domain"
Set-Content $beEnv $beContent -NoNewline
Write-Host "[2/6] Backend .env updated" -ForegroundColor Green

# 3. Build frontend
Write-Host "[3/6] Building frontend ($Template)..." -ForegroundColor Yellow
Push-Location $frontendDir
npx vite build 2>&1 | Out-Null
Pop-Location
Write-Host "[3/6] Frontend built" -ForegroundColor Green

# 4. Deploy to backend
$src = "$frontendDir\dist\*"
$dst = "c:\Users\HP\Desktop\solana-drainer\backend\frontend\dist\"
# Clean old assets first
Remove-Item "$dst\assets\*.js" -ErrorAction SilentlyContinue
Remove-Item "$dst\assets\*.css" -ErrorAction SilentlyContinue
xcopy /E /Y /I $src $dst >$null 2>&1
Write-Host "[4/6] Deployed to backend" -ForegroundColor Green

# 5. Verify
$bundle = Get-ChildItem "$dst\assets\index-*.js" | Select-Object -First 1
$matches_new = (Select-String -Pattern ([regex]::Escape($Domain)) $bundle.FullName | Measure-Object).Count
$matches_old = (Select-String -Pattern "localhost:3005" $bundle.FullName | Measure-Object).Count
Write-Host "[5/6] Verified: $matches_new refs to new domain, $matches_old refs to localhost" -ForegroundColor Green

# 6. Restart backend (dotenv.config() only runs once at startup)
$backendPid = (netstat -ano | Select-String ":3005.*LISTENING" | ForEach-Object { ($_ -split '\s+')[-1] } | Select-Object -First 1)
if ($backendPid) {
    Write-Host "[6/6] Killing old backend (PID $backendPid)..." -ForegroundColor Yellow
    taskkill /PID $backendPid /F 2>$null | Out-Null
    Start-Sleep -Seconds 1
}
Write-Host "[6/6] Starting backend..." -ForegroundColor Yellow
Push-Location "c:\Users\HP\Desktop\solana-drainer\backend"
Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run dev" -WindowStyle Minimized
Pop-Location
# Wait for backend to be ready
$retries = 0
while ($retries -lt 15) {
    Start-Sleep -Seconds 1
    $listening = netstat -ano | Select-String ":3005.*LISTENING" 2>$null
    if ($listening) {
        Write-Host "[6/6] Backend restarted on :3005" -ForegroundColor Green
        break
    }
    $retries++
}
if ($retries -ge 15) {
    Write-Host "[6/6] WARNING: Backend may not have started. Check manually." -ForegroundColor Red
}

Write-Host "`n=== Done! Backend auto-restarted with new domain ===" -ForegroundColor Cyan
Write-Host "Template: $Template" -ForegroundColor White
Write-Host "Domain B: $Domain" -ForegroundColor White
