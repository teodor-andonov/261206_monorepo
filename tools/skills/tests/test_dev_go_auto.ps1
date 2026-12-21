#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot '../skills/dev-go-auto/scripts/Invoke-DevGoQueue.ps1'
$global:DevGoAutoTest_step = 0
$global:DevGoAutoTest_launches = [Collections.Generic.List[string]]::new()
$global:DevGoAutoTest_dirty = $false
$global:DevGoAutoTest_leaveDirty = $false
$global:DevGoAutoTest_sawDirty = $false
$global:DevGoAutoTest_failTurn = $false
$global:DevGoAutoTest_staleRemote = $false
$global:DevGoAutoTest_cancelled = $false
$global:DevGoAutoTest_blocked = $false

function git {
    $global:LASTEXITCODE = 0
    switch ($args[0]) {
        'branch' { 'spec/test-auto' }
        'remote' { 'https://github.com/example/test-auto.git' }
        'status' { if ($global:DevGoAutoTest_dirty) { ' M work.txt' } }
        'rev-parse' { ('0' * 39) + $global:DevGoAutoTest_step }
        'ls-remote' {
            $remote = if ($global:DevGoAutoTest_staleRemote -and $global:DevGoAutoTest_step) { 0 } else { $global:DevGoAutoTest_step }
            ('0' * 39) + $remote + "`trefs/heads/spec/test-auto"
        }
        'merge-base' { }
        default { throw "Unexpected git command: $args" }
    }
}

function gh {
    $global:LASTEXITCODE = 0
    $n = [int]($args[1] -split '/')[-1]
    $done = $n -ge 101 -and $n -le (101 + $global:DevGoAutoTest_step)
    $state = if ($done) { 'closed' } else { 'open' }
    $reason = if ($done) { 'completed' } else { $null }
    if ($n -eq 101 -and $global:DevGoAutoTest_cancelled) { $reason = 'not_planned' }
    $body = switch ($n) {
        100 { "## Ordered tasks`n- [ ] #101`n- [x] #102`n- [ ] #103`n- [ ] #104`n`n## References`n#999" }
        102 { if ($global:DevGoAutoTest_blocked) { "## Blocked by`n#105" } else { "## Blocked by`n#101" } }
        103 { "## Blocked by`n#102" }
        104 { "## Blocked by`n#103" }
        default { "## Blocked by`nNone." }
    }
    if ($n -notin 100,101,102,103,104,105) { throw "Unexpected issue #$n" }
    @{ number=$n; state=$state; state_reason=$reason; title="Task $n"; body=$body } |
        ConvertTo-Json -Compress
}

function MockCodex {
    $global:LASTEXITCODE = 0
    if ($args -notcontains 'exec' -or $args -contains 'resume' -or $args -contains '--dangerously-bypass-approvals-and-sandbox') {
        throw "Worker did not start a fresh sandboxed session: $args"
    }
    $global:DevGoAutoTest_launches.Add($args[-1])
    if ($global:DevGoAutoTest_dirty) { $global:DevGoAutoTest_sawDirty = $true }
    if ($global:DevGoAutoTest_failTurn) {
        '{"type":"turn.failed","error":{"message":"Simulated usage limit"}}'
        return
    }
    $global:DevGoAutoTest_step++
    if (-not $global:DevGoAutoTest_leaveDirty) { $global:DevGoAutoTest_dirty = $false }
    '{"type":"turn.completed","usage":{"input_tokens":20,"cached_input_tokens":7,"output_tokens":3}}'
}

function Assert-Launches([string]$Expected) {
    $actual = $global:DevGoAutoTest_launches -join ','
    if ($actual -cne $Expected) { throw "Expected prompts '$Expected', got '$actual'." }
}

function Assert-Stops([string]$Like) {
    try {
        & $runner -Spec 100 -MaxIssues 2 -CodexCommand MockCodex
    }
    catch {
        if ($_.Exception.Message -like $Like) { return }
        throw
    }
    throw "Expected a stop matching '$Like'."
}

$global:DevGoAutoTest_cancelled = $true
Assert-Stops 'Issue #101 is closed without a completed result*'
$global:DevGoAutoTest_cancelled = $false
Assert-Launches ''

$global:DevGoAutoTest_blocked = $true
Assert-Stops 'Issue #102 is blocked by #105*'
$global:DevGoAutoTest_blocked = $false
Assert-Launches ''

$global:DevGoAutoTest_failTurn = $true
Assert-Stops 'Codex did not finish #102 cleanly*'
Assert-Launches '$dev-go #102'
$global:DevGoAutoTest_failTurn = $false
$global:DevGoAutoTest_launches.Clear()

$global:DevGoAutoTest_staleRemote = $true
Assert-Stops 'Commit for #102 is not the tip*'
Assert-Launches '$dev-go #102'
$global:DevGoAutoTest_staleRemote = $false
$global:DevGoAutoTest_step = 0
$global:DevGoAutoTest_launches.Clear()

$global:DevGoAutoTest_dirty = $true
$global:DevGoAutoTest_leaveDirty = $true
Assert-Stops 'Checkout still has local edits*'
Assert-Launches '$dev-go #102'
if (-not $global:DevGoAutoTest_dirty) { throw 'Unresolved edits were not preserved.' }

$global:DevGoAutoTest_step = 0
$global:DevGoAutoTest_launches.Clear()
$global:DevGoAutoTest_leaveDirty = $false
$global:DevGoAutoTest_sawDirty = $false
& $runner -Spec 100 -CodexCommand MockCodex
Assert-Launches '$dev-go #102,$dev-go #103,$dev-go #104'
if (-not $global:DevGoAutoTest_sawDirty) { throw 'First task did not inherit the existing edits.' }

$global:DevGoAutoTest_step = 0
$global:DevGoAutoTest_launches.Clear()
& $runner -Spec 100 -MaxIssues 2 -CodexCommand MockCodex
Assert-Launches '$dev-go #102,$dev-go #103'
Write-Host 'Queue tests passed (no real Codex, GitHub, or Git writes).'
