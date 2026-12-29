[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('listen', 'speak')]
    [string]$Mode,
    # Optional local WAV input/output for diagnostics without using a microphone or speakers.
    [ValidateNotNullOrEmpty()]
    [string]$WaveFile
)

# Keep the script ASCII for Windows PowerShell 5.1. Pipe bytes are always UTF-8.
$ErrorActionPreference = 'Stop'
$failure = 1
$engine = $null

function Select-PreferredLanguage($Items) {
    $chinese = $Items | Where-Object { $_.Culture.TwoLetterISOLanguageName -eq 'zh' }
    $mainland = $chinese | Where-Object { $_.Culture.Name -eq 'zh-CN' }
    if ($mainland) { return @($mainland)[0] }
    if ($chinese) { return @($chinese)[0] }
    return @($Items)[0]
}

try {
    Add-Type -AssemblyName System.Speech
    if ($Mode -eq 'listen') {
        $failure = 2
        $info = Select-PreferredLanguage ([System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers())
        if (-not $info) { throw 'No installed recognizer' }
        $engine = [System.Speech.Recognition.SpeechRecognitionEngine]::new($info)
        $engine.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new())
        $engine.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(750)
        $engine.EndSilenceTimeoutAmbiguous = [TimeSpan]::FromMilliseconds(1200)

        $failure = 3
        if ($WaveFile) { $engine.SetInputToWaveFile($WaveFile) }
        else { $engine.SetInputToDefaultAudioDevice() }
        $result = $engine.Recognize([TimeSpan]::FromSeconds(11))
        if ($result) {
            $bytes = [Text.Encoding]::UTF8.GetBytes($result.Text)
            [Console]::OpenStandardOutput().Write($bytes, 0, $bytes.Length)
        }
    }
    else {
        $reader = [IO.StreamReader]::new([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)
        try { $text = $reader.ReadToEnd() }
        finally { $reader.Dispose() }
        $failure = 4
        $engine = [System.Speech.Synthesis.SpeechSynthesizer]::new()
        $voices = $engine.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo }
        $voice = Select-PreferredLanguage $voices
        if (-not $voice) { throw 'No enabled voice' }
        $engine.SelectVoice($voice.Name)

        $failure = 5
        if ($WaveFile) { $engine.SetOutputToWaveFile($WaveFile) }
        else { $engine.SetOutputToDefaultAudioDevice() }
        $engine.Speak($text)
    }
}
catch { exit $failure }
finally {
    if ($null -ne $engine) { $engine.Dispose() }
}
