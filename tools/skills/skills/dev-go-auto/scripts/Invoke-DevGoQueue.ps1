#requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateRange(1,2147483647)][int]$Spec,
    [ValidatePattern('^[\w.-]+/[\w.-]+$')][string]$Repo,
    [ValidatePattern('^(spec|dev)/[A-Za-z0-9._/-]+$')][string]$Branch,
    [ValidateRange(0,2147483647)][int]$MaxIssues = 0,
    [string]$Checkout = '.',
    [string]$CodexCommand = 'codex'
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

function Invoke-Checked([string]$Command, [string[]]$Arguments) {
    $result = & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed (exit $LASTEXITCODE)." }
    return $result
}

function Get-Issue([int]$Number) {
    $json = Invoke-Checked gh @('api', "repos/$Repo/issues/$Number")
    $issue = ($json -join "`n") | ConvertFrom-Json
    if ($issue.number -ne $Number -or $issue.pull_request -or $issue.state -notin 'open','closed') {
        throw "GitHub did not return a valid issue #$Number."
    }
    return $issue
}

function Assert-Branch {
    $current = Invoke-Checked git @('branch','--show-current')
    if ($current -cne $Branch) { throw "Expected branch '$Branch', found '$current'. No switch performed." }
}

function Get-RemoteHead {
    $result = @(Invoke-Checked git @('ls-remote','--exit-code','origin',"refs/heads/$Branch"))
    if ($result.Count -ne 1 -or $result[0] -notmatch '^(?<sha>[0-9a-f]{40,64})\s+refs/heads/') {
        throw "Could not verify the tip of origin/$Branch."
    }
    return $Matches.sha
}

# This version deliberately supports ordered numeric issue checklists, not arbitrary Markdown.
function Get-OrderedIssues([string]$Body) {
    $sections = [regex]::Matches($Body, '(?im)^##[ \t]+Ordered tasks[ \t]*\r?$')
    if ($sections.Count -ne 1) { throw "Expected one '## Ordered tasks' section in spec #$Spec." }
    $header = $sections[0]
    $section = ($Body.Substring($header.Index + $header.Length) -split '(?m)^#{1,2}[ \t]+', 2)[0]
    $lines = @($section -split '\r?\n' | Where-Object { $_.Trim() })
    if (-not $lines.Count) { throw 'Ordered tasks is empty.' }
    $seen = [Collections.Generic.HashSet[int]]::new()
    foreach ($line in $lines) {
        if ($line -notmatch '^\s*-\s+\[[ xX]\]\s+#(?<n>[1-9][0-9]*)(?:\s|$)') {
            throw 'Each Ordered tasks line must start with - [ ] #123 or - [x] #123.'
        }
        $n = [int]$Matches.n
        if ($n -eq $Spec -or -not $seen.Add($n)) { throw "Invalid or duplicate child issue #$n." }
        $n
    }
}

function Assert-Clean {
    if (@(Invoke-Checked git @('status','--porcelain','--untracked-files=normal')).Count) {
        throw 'Checkout still has local edits. They were left in place; review the current ticket before advancing.'
    }
}

$mutex = [Threading.Mutex]::new($false, 'Local\CodexIssueQueue-v1')
$locked = $false
$locationPushed = $false
try {
    try { $locked = $mutex.WaitOne(0) }
    catch [Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { throw 'Another issue queue is already running.' }
    Push-Location -LiteralPath $Checkout
    $locationPushed = $true
    $origin = Invoke-Checked git @('remote','get-url','origin')
    if ($origin -notmatch '^(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)(?<repo>[\w.-]+/[\w.-]+)$') {
        throw 'Expected an HTTPS or SSH GitHub origin.'
    }
    $originRepo = $Matches.repo -replace '\.git$',''
    if (-not $Repo) { $Repo = $originRepo }
    if ($originRepo -ine $Repo) { throw "The checkout's origin does not match $Repo." }
    if (-not $Branch) { $Branch = Invoke-Checked git @('branch','--show-current') }
    if ($Branch -notmatch '^(spec|dev)/[A-Za-z0-9._/-]+$') {
        throw 'Use the existing spec/ or dev/ branch. No switch performed.'
    }
    Assert-Branch
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
        throw 'GitHub CLI is required on PATH. Install it and sign in with gh auth login.'
    }
    $specIssue = Get-Issue $Spec
    if ($specIssue.state -ne 'open') { throw "Spec #$Spec is closed." }
    $ordered = @(Get-OrderedIssues $specIssue.body)
    $started = 0
    foreach ($n in $ordered) {
        $issue = Get-Issue $n
        if ($issue.state -eq 'closed') {
            if ($issue.state_reason -ne 'completed') { throw "Issue #$n is closed without a completed result. Review before advancing." }
            Write-Host "Skip #$n (complete)"
            continue
        }
        if ($MaxIssues -gt 0 -and $started -ge $MaxIssues) { Write-Host "Limit reached. Next issue: #$n"; break }
        if (-not (Get-Command $CodexCommand -ErrorAction SilentlyContinue)) {
            throw 'Codex CLI not found. Install it or supply -CodexCommand with the full executable path.'
        }
        Assert-Branch
        if ($started -gt 0) { Assert-Clean }
        elseif (@(Invoke-Checked git @('status','--porcelain','--untracked-files=normal')).Count) {
            Write-Host "Starting #$n with the existing local edits intact."
        }
        $before = Invoke-Checked git @('rev-parse','HEAD')
        if ((Get-RemoteHead) -cne $before) { throw 'Local and remote branch tips differ. Review and synchronize manually.' }
        # The checklist is sequential. Also honor explicit numeric blockers in the ticket.
        $blockers = [regex]::Match([string]$issue.body, '(?ims)^##[ \t]+Blocked by[ \t]*\r?$\s*(.*?)(?=^#{1,2}[ \t]+|\z)')
        if ($blockers.Success) {
            $refs = [regex]::Matches($blockers.Groups[1].Value, '#([1-9][0-9]*)')
            if (-not $refs.Count -and $blockers.Groups[1].Value.Trim() -notmatch '^none\.?$') {
                throw "Issue #$n has an unrecognized blocker; review before advancing."
            }
            foreach ($ref in $refs) {
                if ((Get-Issue ([int]$ref.Groups[1].Value)).state_reason -ne 'completed') {
                    throw "Issue #$n is blocked by $($ref.Value)."
                }
            }
        }

        $prompt = '$dev-go #{0}' -f $n
        Write-Host "Starting fresh Codex session for #$n"
        $started++
        $completed = $false
        $failed = $false
        $watch = [Diagnostics.Stopwatch]::StartNew()
        $cliArgs = @('--ask-for-approval','never','-c','sandbox_workspace_write.network_access=true',
            'exec','--sandbox','workspace-write','--json',$prompt)
        & $CodexCommand @cliArgs | ForEach-Object {
            try { $event = $_ | ConvertFrom-Json -ErrorAction Stop }
            catch { return }
            switch ($event.type) {
                'turn.completed' {
                    $completed = $true
                    $u = $event.usage
                    if ($u) { Write-Host "Tokens: input $($u.input_tokens), cached input $($u.cached_input_tokens), output $($u.output_tokens)" }
                }
                'turn.failed' { $failed = $true; Write-Warning $event.error.message }
                'error' { $failed = $true; Write-Warning $event.message }
                'item.completed' {
                    if ($event.item.type -eq 'agent_message') { Write-Host $event.item.text }
                }
            }
        }
        $exit = $LASTEXITCODE
        $watch.Stop()
        Write-Host ("Issue #{0}: {1:n1} min" -f $n, $watch.Elapsed.TotalMinutes)
        if ($exit -ne 0 -or $failed -or -not $completed) { throw "Codex did not finish #$n cleanly. Check the session before retrying." }
        Assert-Branch
        Assert-Clean
        $after = Invoke-Checked git @('rev-parse','HEAD')
        if ($after -ceq $before) { throw "No new commit for #$n." }
        Invoke-Checked git @('merge-base','--is-ancestor',$before,$after) | Out-Null
        if ((Get-RemoteHead) -cne $after) { throw "Commit for #$n is not the tip of origin/$Branch." }
        if ((Get-Issue $n).state_reason -ne 'completed') { throw "#$n is not marked completed on GitHub." }
        Write-Host "Verified #$n at $after"
    }
    Write-Host "Queue stopped after $started task(s)."
}
finally {
    if ($locationPushed) { Pop-Location }
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
