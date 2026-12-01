; ============================================================================
; CodeNext Setup - NSIS hooks for Tauri apps (SERVER_RULES.md, rule 5).
; Original: apps/codenext-setup/nsis/codenext-installer-tauri.nsh. package-app.js
; (uninstaller) copies it to <app>/src-tauri/nsis/codenext-installer.nsh, which
; tauri.conf.json uses as bundle.windows.nsis.installerHooks. Do not edit the copy.
;
; Pairs with scripts/patch-tauri-nsis.js, which patches Tauri's installer.nsi:
;   - declares Var CodeNextOpenApp;
;   - .onInit: opened by hand (no /S) -> SetSilent + CodeNextOpenApp=1;
;   - un.onInit: uninstaller opened by hand -> runs CodeNext-Uninstall.exe;
;   - per-user default folder %LOCALAPPDATA%\Programs\<product> (as CodeNext Setup).
; The CodeNext Setup UI always runs this NSIS with /S. The wizard never shows.
;
; CodeNext-Uninstall.exe (package-app.js uninstaller -> <app>/build/) is packed by
; the File below, not by tauri.conf.json bundle.resources: tauri-build checks
; resources on every cargo build/test/dev, so a fresh checkout without the
; generated file would no longer compile. Here it is only needed by `tauri build`
; (makensis fails loudly if it is missing).
; ============================================================================

; At include time (not inside a macro): the folder of this copy, <app>/src-tauri/nsis.
!define CODENEXT_UNINSTALLER "${__FILEDIR__}\..\..\build\CodeNext-Uninstall.exe"

!macro NSIS_HOOK_PREINSTALL
  ; An old Electron (electron-builder) install of this product is removed first,
  ; silently. It is recognised by: an uninstall key that is not Tauri's own
  ; ("${PRODUCTNAME}"), a DisplayName "${PRODUCTNAME}" or "${PRODUCTNAME} <version>",
  ; and a QuietUninstallString running "...\Uninstall ${PRODUCTNAME}.exe" (the
  ; electron-builder uninstaller, e.g. '"<dir>\Uninstall File Explorer.exe" /currentuser /S').
  StrCpy $R0 0
  codenext_legacy_loop:
    EnumRegKey $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall" $R0
    StrCmp $R1 "" codenext_legacy_done
    IntOp $R0 $R0 + 1
    StrCmp $R1 "${PRODUCTNAME}" codenext_legacy_loop
    ReadRegStr $R2 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "DisplayName"
    StrCmp $R2 "${PRODUCTNAME}" codenext_legacy_name_ok
    StrLen $R5 "${PRODUCTNAME} "
    StrCpy $R6 $R2 $R5
    StrCmp $R6 "${PRODUCTNAME} " 0 codenext_legacy_loop
    codenext_legacy_name_ok:
    ReadRegStr $R3 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "QuietUninstallString"
    ${StrLoc} $R5 $R3 "\Uninstall ${PRODUCTNAME}.exe$\"" ">"
    StrCmp $R5 "" codenext_legacy_loop
    ; Uninstaller path = text inside the leading quotes; its folder = the old install.
    StrCpy $R4 $R3 "" 1
    ${StrLoc} $R5 $R4 "$\"" ">"
    StrCpy $R4 $R4 $R5
    ${GetParent} $R4 $R6
    ; _?= runs the uninstaller in place, so ExecWait really waits (without it, an
    ; NSIS uninstaller copies itself to %TEMP% and returns at once).
    DetailPrint "Removing the previous version: $R3"
    ExecWait '$R3 _?=$R6' $R7
    Delete "$R4"
    RMDir "$R6"
    ; The old install may have been this same folder: recreate it for the new files.
    SetOutPath $INSTDIR
  codenext_legacy_done:
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Tauri writes InstallLocation in quotes; CodeNext Setup reads it as a plain path.
  WriteRegStr SHCTX "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  ; "Uninstall" in Windows Settings > Apps opens the CodeNext uninstaller.
  SetOutPath $INSTDIR
  File "/oname=CodeNext-Uninstall.exe" "${CODENEXT_UNINSTALLER}"
  WriteRegStr SHCTX "${UNINSTKEY}" "UninstallString" '"$INSTDIR\CodeNext-Uninstall.exe"'
  ; CodeNext Setup passes electron-builder's --no-desktop-shortcut; Tauri only knows /NS
  ; (which also drops the Start menu shortcut), so remove the desktop one here.
  ClearErrors
  ${GetOptions} $CMDLINE "--no-desktop-shortcut" $R0
  ${IfNot} ${Errors}
    Delete "$DESKTOP\${PRODUCTNAME}.lnk"
  ${EndIf}
  ; Open the app when the installer was opened by hand (CodeNextOpenApp) and after a
  ; silent auto-update ("/S /UPDATE" from src-tauri/src/updater.rs, which exits the
  ; app first). Stock Tauri only relaunches with /R (.onInstSuccess), so skip it then.
  ClearErrors
  ${GetOptions} $CMDLINE "/R" $R0
  ${If} ${Errors}
    ${If} $CodeNextOpenApp == "1"
    ${OrIf} $UpdateMode = 1
      Exec '"$INSTDIR\${MAINBINARYNAME}.exe"'
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Tauri only removes its own files; CodeNext-Uninstall.exe was added by the hook above.
  ; (Still in use when CodeNext-Uninstall.exe /S forwarded here; it is then left behind.)
  Delete "$INSTDIR\CodeNext-Uninstall.exe"
  RMDir "$INSTDIR"
  ; Stock Tauri keeps Software\<manufacturer>\<product> (install folder) unless the
  ; wizard's "delete app data" box is ticked, which never shows here. Not on updates.
  ${If} $UpdateMode <> 1
    DeleteRegKey SHCTX "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty SHCTX "${MANUKEY}"
    ; Leftovers outside $INSTDIR (not on updates: a silent "/S /UPDATE" install never
    ; runs this uninstaller, and the wizard's reinstall path passes /UPDATE to it):
    ; the "Reciclagem - <product>" shortcut the app creates on the user's desktop, and
    ; the WebView2 cache (EBWebView). Stock Tauri removes the latter only with the
    ; "delete app data" box; $APPDATA\${BUNDLEID} (the user's settings) stays.
    ; Last, as SetShellVarContext also switches SHCTX to HKCU.
    SetShellVarContext current
    Delete "$DESKTOP\Reciclagem - ${PRODUCTNAME}.lnk"
    RMDir /r "$LOCALAPPDATA\${BUNDLEID}"
  ${EndIf}
!macroend
