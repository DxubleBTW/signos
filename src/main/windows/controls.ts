import { execFile } from 'node:child_process'
import { join } from 'node:path'
import type { Control } from './desktop'

/** Presses buttons through Windows UI Automation, the same door that screen readers use. No mouse is moved. */

const POWERSHELL = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')

/** Both scripts are fixed text. The window and the control go in as numbers and Base64, over standard input, and are never run. */
const START = `$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
# Without this, the buttons of older programs have no type. Inside PowerShell the first try always fails, and the second one works.
$old=[Reflection.Assembly]::Load('UIAutomationClientsideProviders, Version=4.0.0.0, Culture=neutral, PublicKeyToken=31bf3856ad364e35').GetName()
foreach($try in 1,2){try{[Windows.Automation.ClientSettings]::RegisterClientSideProviderAssembly($old);break}catch{}}
$window,$id,$name=[Console]::In.ReadToEnd().Trim().Split(' ')
$A=[Windows.Automation.AutomationElement]
$root=$A::FromHandle([IntPtr][int64]$window)
`
const LIST = `${START}
$T=[Windows.Automation.ControlType]
$kinds=$T::Button,$T::Hyperlink,$T::MenuItem,$T::TabItem,$T::CheckBox,$T::RadioButton,$T::ListItem,$T::TreeItem,$T::ComboBox,$T::SplitButton,$T::Edit
$P=[Windows.Automation.PropertyCondition]
$any=New-Object Windows.Automation.OrCondition ([Windows.Automation.Condition[]]($kinds|%{New-Object $P $A::ControlTypeProperty,$_}))
$want=New-Object Windows.Automation.AndCondition ([Windows.Automation.Condition[]]@((New-Object $P $A::IsEnabledProperty,$true),(New-Object $P $A::IsOffscreenProperty,$false),$any))
$cache=New-Object Windows.Automation.CacheRequest
$cache.Add($A::NameProperty);$cache.Add($A::RuntimeIdProperty)
# A browser builds the list of a page only after somebody asks for it, and piece by piece.
if($root.Current.ClassName -match '^(Chrome_WidgetWin|Mozilla)'){
  $page=New-Object $P $A::ControlTypeProperty,$T::Document
  $before=-1
  for($i=0;$i -lt 12;$i++){
    $doc=$root.FindFirst('Descendants',$page)
    $now=if($doc){$doc.FindAll('Descendants',$want).Count}else{0}
    if($now -gt 0 -and $now -eq $before){break}
    $before=$now
    Start-Sleep -Milliseconds 250
  }
}
$on=$cache.Activate()
$found=$root.FindAll('Descendants',$want)
$on.Dispose()
$list=@(foreach($e in ($found|Select-Object -First 1500)){$n=$e.Cached.Name;if($n){@{name=$n;id=($e.GetCachedPropertyValue($A::RuntimeIdProperty) -join '.')}}})
ConvertTo-Json -Compress -InputObject $list`

const PRESS = `${START}
$name=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($name))
$e=$root.FindFirst('Descendants',(New-Object Windows.Automation.PropertyCondition $A::RuntimeIdProperty,([int[]]$id.Split('.'))))
if(!$e -or $e.Current.Name -cne $name -or !$e.Current.IsEnabled){'gone';exit}
$p=$null
foreach($kind in 'Invoke','Toggle','SelectionItem','ExpandCollapse'){
  if($e.TryGetCurrentPattern(("Windows.Automation.\${kind}Pattern" -as [type])::Pattern,[ref]$p)){
    'pressed'
    [Console]::Out.Flush()
    switch($kind){'Invoke'{$p.Invoke()}'Toggle'{$p.Toggle()}'SelectionItem'{$p.Select()}'ExpandCollapse'{$p.Expand()}}
    exit
  }
}
$e.SetFocus()
'pressed'`

function run(script: string, input: string, timeout: number): Promise<{ out: string; failed: boolean }> {
  return new Promise((resolve) => {
    const child = execFile(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Restricted', '-Command', script],
      { windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024 },
      (error, out) => resolve({ out: out.trim(), failed: Boolean(error) })
    )
    child.stdin?.on('error', () => undefined)
    child.stdin?.end(input)
  })
}

const LINE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g
export function readControls(json: string): Control[] {
  let raw: unknown
  try {
    raw = JSON.parse(json || '[]')
  } catch {
    return []
  }
  return (Array.isArray(raw) ? raw : [raw]).flatMap((c: unknown) => {
    const { name, id } = (c ?? {}) as { name?: unknown; id?: unknown }
    return typeof name === 'string' && name.replace(LINE, ' ').trim() && typeof id === 'string' && /^-?\d+(?:\.-?\d+)*$/.test(id) ? [{ name, id }] : []
  })
}

export async function listControls(window: bigint): Promise<Control[]> {
  const { out, failed } = await run(LIST, `${window}`, 12_000)
  return failed ? [] : readControls(out)
}

export async function pressControl(window: bigint, { id, name }: Control): Promise<boolean> {
  // A button that opens a question can keep Windows waiting. It was pressed all the same.
  const { out } = await run(PRESS, `${window} ${id} ${Buffer.from(name, 'utf8').toString('base64')}`, 8_000)
  return out.startsWith('pressed')
}
