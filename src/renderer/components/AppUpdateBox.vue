<template>
  <div class="app-update-box">
    <div v-if="download" class="download">
      <!-- what is downloading (e.g. "Downloading add-on 2 of 4: The Courier") and how far -->
      <div v-if="download.description" class="download-text">
        {{ download.description }}<span v-if="download.size" class="percent">{{ percent }} %</span>
      </div>
      <v-progress-linear
        v-if="download.size"
        :value="download.size ? download.progress / download.size * 100 : null"
      />
      <v-progress-linear v-else indeterminate />
    </div>
    <div v-if="updateInfo" class="update-box">
      <!-- the app's own files only (about 10 MB), when this release has them for this installation -->
      <QuickUpdater
        v-if="updateInfo.quick && !(fullInstaller && installerUrl)"
        :quick="updateInfo.quick"
        :has-installer="!!installerUrl"
        @full-installer="fullInstaller = true"
      />
      <InstallerDownloader
        v-else
        :file-u-r-l="installerUrl"
        :title-text="$t('index.update.new-version-available')"
        :download-button-text="$t('index.update.download')"
        :install-button-text="$t('index.update.install-new-version')"
        :installer-error-text="$t('index.update.installer-error')"
        :starting-text="$t('index.update.starting')"
      />

      <h4>{{ $t('index.update.release-notes') }} <span class="release-version">v{{ updateInfo.version }}</span></h4>
      <div class="update-release-notes">
        <!-- HTML from src/main/modules/releaseNotes.js (markdown-it, raw HTML escaped) -->
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div class="release-notes-html" @click="openReleaseNoteLink" v-html="updateInfo.releaseNotes" />
      </div>
    </div>
  </div>
</template>

<script>
import { shell } from 'electron'
import { mapState } from 'vuex'

import InstallerDownloader from '@/components/InstallerDownloader'
import QuickUpdater from '@/components/QuickUpdater'

const isMac = process.platform === 'darwin'
const isWin = process.platform === 'win32'

export default {
  components: {
    InstallerDownloader,
    QuickUpdater
  },

  data () {
    return {
      isMac,
      isWin,
      // the player asked for the full installer although a quick update is offered
      fullInstaller: false
    }
  },

  computed: {
    ...mapState({
      download: state => state.download,
      updateInfo: state => state.updateInfo
    }),

    // this platform's installer: none when the newer releases are quick-only (pack only)
    installerUrl () {
      const urls = (this.updateInfo && this.updateInfo.assetUrl) || {}
      return (isWin ? urls.exe : isMac ? urls.dmg : urls.appImage) || null
    },

    percent () {
      const { progress, size } = this.download || {}
      return size ? Math.min(100, Math.round((progress || 0) / size * 100)) : 0
    }
  },

  methods: {
    // a link in the release notes opens in the system browser, never inside the app window
    openReleaseNoteLink (ev) {
      const link = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null
      if (!link) return
      ev.preventDefault()
      if (/^https?:/i.test(link.href)) shell.openExternal(link.href)
    }
  }
}
</script>

<style lang="sass" scoped>
.download
  padding: 6px 20px

  .download-text
    display: flex
    justify-content: center
    gap: 10px
    font-size: 14px
    margin-bottom: 4px

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

  .percent
    font-weight: 500

.update-box
  padding: 12px 20px 16px
  color: black
  text-align: center

  +theme using ($theme)
    background-color: map-get($theme, 'update-box-backgrouncolor')

  .release-version
    font-weight: 400
    opacity: .8
    margin-left: 4px

  .update-action
    margin: 20px 0

  .update-note
    font-style: italic
    margin-bottom: 10px

  .update-release-notes
    max-height: 25vh
    overflow: auto
    text-align: left

    &::-webkit-scrollbar
      width: 8px
      height: 8px

    &::-webkit-scrollbar-track
      background: #f0f0f0
      border-radius: 10px

    &::-webkit-scrollbar-thumb
      background: linear-gradient(180deg, #4e9af1, #0056b3)
      border-radius: 10px

      &:hover
        background: linear-gradient(180deg, #66b2ff, #007bff)

  // release notes (Markdown from GitHub): the app's own font and the update box's colours, with
  // small gaps and GitHub's list / table / code layout
  .release-notes-html
    word-wrap: break-word

    > :deep(:first-child)
      margin-top: 0 !important

    > :deep(:last-child)
      margin-bottom: 0 !important

    :deep(p), :deep(blockquote), :deep(ul), :deep(ol), :deep(dl), :deep(table), :deep(pre)
      margin-top: 0
      margin-bottom: 8px

    :deep(h1), :deep(h2), :deep(h3), :deep(h4), :deep(h5), :deep(h6)
      margin-top: 12px
      margin-bottom: 6px

    :deep(ul), :deep(ol)
      padding-left: 2em

    :deep(ul)
      list-style: disc

    :deep(ol)
      list-style: decimal

    :deep(ul ul), :deep(ol ul)
      list-style: circle

    :deep(ul ul), :deep(ul ol), :deep(ol ol), :deep(ol ul)
      margin-top: 0
      margin-bottom: 0

    :deep(li > p)
      margin-top: 8px

    :deep(a)
      color: white

    :deep(blockquote)
      padding: 0 1em
      border-left: .25em solid rgba(0, 0, 0, .3)

    :deep(code)
      padding: .2em .4em
      font-size: 85%
      border-radius: 6px
      background-color: rgba(0, 0, 0, .12)

    :deep(pre)
      padding: 10px
      overflow: auto
      border-radius: 6px
      background-color: rgba(0, 0, 0, .12)

      code
        padding: 0
        background: transparent

    :deep(table)
      border-collapse: collapse

      th, td
        padding: 4px 10px
        border: 1px solid rgba(0, 0, 0, .3)

    :deep(img)
      max-width: 100%
</style>
