// The service worker of both sites. It only shows notifications: pages and data never go through it.
// The browser runs this file as it is, so it imports nothing.
/* global self */

const HOME = '/'
// Everything on an iPhone, and Safari on a Mac. Chrome and Edge call themselves 537.36 for ever.
const isWebKit = /AppleWebKit\/(?!537\.36)/.test(self.navigator.userAgent)

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })

const ANSWER_MS = 500

/** Whether somebody looks at a page that tells them already, by its sound or by what it shows. One that does not answer does not. */
async function isKnown(tag) {
  const inFront = (await windows()).filter((page) => page.focused)
  const answers = inFront.map(
    (page) =>
      new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel()
        const answer = (isIt) => {
          port1.close()
          resolve(isIt)
        }
        port1.onmessage = ({ data }) => answer(data === true)
        setTimeout(answer, ANSWER_MS, false)
        page.postMessage({ type: 'laffa-known', tag }, [port2])
      }),
  )
  return (await Promise.all(answers)).includes(true)
}

/** A page of this site, whatever a message says. */
function pathOf(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return HOME
  const url = new URL(value, self.location.origin)
  return url.origin === self.location.origin ? url.pathname + url.search : HOME
}

function read(event) {
  try {
    const data = event.data.json()
    if (typeof data.title === 'string') return data
  } catch {
    // The browser would write a text of its own if nothing was shown.
  }
  return { title: 'لفه' }
}

async function show({ title, body, tag, path, lang, dir }) {
  // Safari takes the permission away if nothing is shown.
  if (!isWebKit && (await isKnown(tag))) return
  await self.registration.showNotification(title, {
    body, tag, renotify: Boolean(tag), lang, dir, icon: '/icon-192.png', badge: '/badge-96.png', data: { path: pathOf(path) },
  })
}

/** The bell of every open page counts again, also if nothing is shown here. */
async function ring() {
  for (const page of await windows()) page.postMessage({ type: 'laffa-new' })
}

async function open(path) {
  const [page] = await windows()
  if (page) {
    try {
      await page.focus()
      // The page goes there itself, and asks first if a form has something unsaved.
      page.postMessage({ type: 'laffa-open', path })
      return
    } catch {
      // It may not come to the front.
    }
  }
  await self.clients.openWindow(path)
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('push', (event) => event.waitUntil(Promise.all([show(read(event)), ring().catch(() => {})])))
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(open(pathOf(event.notification.data?.path)))
})
