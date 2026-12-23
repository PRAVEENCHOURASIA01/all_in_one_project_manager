Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "FileFunc.nsh"

!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\Upfront"
!define WEBVIEW "Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

Name "Upfront"
OutFile "..\..\out\Upfront-Windows.exe"
InstallDir "$LOCALAPPDATA\Programs\Upfront"
InstallDirRegKey HKCU "${UNINSTALL}" "InstallLocation"
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma

VIProductVersion "${VERSION}.0"
VIFileVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Upfront"
VIAddVersionKey "FileDescription" "Upfront Setup"
VIAddVersionKey "CompanyName" "PRAVEENCHOURASIA01"
VIAddVersionKey "LegalCopyright" "Free and open source"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Upfront.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Upfront"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!macro CloseUpfront
  nsExec::Exec 'taskkill /IM Upfront.exe'
  Pop $0
  ${If} $0 == 0
    Sleep 1500
    nsExec::Exec 'taskkill /F /IM Upfront.exe'
    Pop $0
    Sleep 500
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK "Upfront needs 64-bit Windows 10 or 11." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
FunctionEnd

Section
  !insertmacro CloseUpfront
  SetRegView 64
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\${WEBVIEW}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKCU "Software\${WEBVIEW}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    DetailPrint "Installing Microsoft WebView2, which Upfront needs to show its window"
    InitPluginsDir
    File "/oname=$PLUGINSDIR\webview2.exe" "..\..\bin\MicrosoftEdgeWebview2Setup.exe"
    ExecWait '"$PLUGINSDIR\webview2.exe" /silent /install' $1
    ${If} $1 != 0
      MessageBox MB_OK "Microsoft WebView2 could not be installed. Connect to the internet and run this installer again." /SD IDOK
      SetErrorLevel 3
      Abort
    ${EndIf}
  ${EndIf}

  SetOutPath "$INSTDIR"
  File "..\..\bin\Upfront.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Upfront.lnk" "$INSTDIR\Upfront.exe"
  CreateShortcut "$DESKTOP\Upfront.lnk" "$INSTDIR\Upfront.exe"

  WriteRegStr HKCU "${UNINSTALL}" "DisplayName" "Upfront"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayIcon" "$INSTDIR\Upfront.exe"
  WriteRegStr HKCU "${UNINSTALL}" "Publisher" "PRAVEENCHOURASIA01"
  WriteRegStr HKCU "${UNINSTALL}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINSTALL}" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  !insertmacro CloseUpfront
  SetRegView 64
  Delete "$INSTDIR\Upfront.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Upfront.lnk"
  Delete "$DESKTOP\Upfront.lnk"
  DeleteRegKey HKCU "${UNINSTALL}"
  ReadRegStr $0 HKCU "Software\Classes\AppUserModelId\Upfront" "CustomActivator"
  ${If} $0 != ""
    DeleteRegKey HKCU "Software\Classes\CLSID\$0"
  ${EndIf}
  DeleteRegKey HKCU "Software\Classes\AppUserModelId\Upfront"
SectionEnd
