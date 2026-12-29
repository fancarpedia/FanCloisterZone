; The Windows installer's first page: the privacy policy (PRIVACY.md of the repository, so there is
; one text only). electron-builder's templates insert a macro of this name before the install page,
; and leave the page out of a silent or automatic update.
; PRIVACY.md is plain ASCII with CR LF line ends (.gitattributes): what the page can show.
!macro licensePage
  !define MUI_PAGE_HEADER_TEXT "Privacy policy"
  !define MUI_PAGE_HEADER_SUBTEXT "What FanCloisterZone sends over the network, and how to turn it off."
  !define MUI_LICENSEPAGE_TEXT_TOP "Press Page Down to see the rest of the text."
  !define MUI_LICENSEPAGE_TEXT_BOTTOM "Click Install to continue."
  !define MUI_LICENSEPAGE_BUTTON "Install"
  !insertmacro MUI_PAGE_LICENSE "${PROJECT_DIR}\PRIVACY.md"
!macroend
