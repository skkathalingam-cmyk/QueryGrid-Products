!macro customInstall
  IfFileExists "$EXEDIR\adminserver_win.zip" adminserver_bundle_found adminserver_bundle_missing
adminserver_bundle_found:
  CreateDirectory "$INSTDIR\resources"
  CopyFiles /SILENT "$EXEDIR\adminserver_win.zip" "$INSTDIR\resources\adminserver_win.zip"
adminserver_bundle_missing:
!macroend