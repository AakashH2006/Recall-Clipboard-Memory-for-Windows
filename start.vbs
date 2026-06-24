Set WshShell = CreateObject("WScript.Shell")
appDir = Left(WScript.ScriptFullName, InStrRev(WScript.ScriptFullName, "\"))
electronExe = appDir & "node_modules\electron\dist\electron.exe"
WshShell.Run Chr(34) & electronExe & Chr(34) & " " & Chr(34) & appDir & "src\main.js" & Chr(34), 0, False
