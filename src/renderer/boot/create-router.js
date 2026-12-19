import VueRouter from 'vue-router'

/**
 * Routes from the pages/*.vue files, as Nuxt 2 builds them: pages/index.vue is '/', every other
 * page '/<file name>', named after the file. Pages load on first visit.
 * @param {Record<string, () => Promise<object>>} files  import.meta.glob result: path -> loader
 */
export function pageRoutes (files) {
  return Object.entries(files)
    .map(([file, load]) => {
      const name = file.replace(/^.*\/pages\//, '').replace(/\.vue$/, '')
      return { name, path: name === 'index' ? '/' : '/' + name, component: load }
    })
    .sort((a, b) => a.path.localeCompare(b.path))
}

export function createRouter (files) {
  const router = new VueRouter({
    mode: 'hash',
    routes: pageRoutes(files),
    linkActiveClass: 'nuxt-link-active',
    linkExactActiveClass: 'nuxt-link-exact-active'
  })
  // As Nuxt 2 does (.nuxt/router.js): push with a callback returns no promise, so pushing the page
  // already open ("NavigationDuplicated") is not an unhandled rejection. plugins/router-patch.js
  // wraps this push again.
  const originalPush = router.push
  router.push = function push (location, onComplete = () => {}, onAbort) {
    return originalPush.call(this, location, onComplete, onAbort)
  }
  return router
}
