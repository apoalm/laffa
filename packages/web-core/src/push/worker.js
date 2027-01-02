// The service worker of both sites. It only shows notifications: pages and data never go through it.
// The browser runs this file as it is, so it imports nothing.
/* global self */

const HOME = '/'
// Everything on an iPhone, and Safari on a Mac. Chrome and Edge call themselves 537.36 for ever.
const isWebKit = /AppleWebKit\/(?!537\.36)/.test(self.navigator.userAgent)

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })

const ANSWER_MS = 500

/** Whether somebody looks at Laffa and hears its sound. A page that does not answer makes none. */
async function isHeard() {
  const inFront = (await windows()).filter((page) => page.focused)
  const answers = inFront.map(
    (page) =>
      new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel()
        const answer = (isOn) => {
          port1.close()
          resolve(isOn)
        }
        port1.onmessage = ({ data }) => answer(data === true)
        setTimeout(answer, ANSWER_MS, false)
        page.postMessage({ type: 'laffa-heard' }, [port2])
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
  // Whoever looks at Laffa with its sound on knows already. Safari takes the permission away if nothing is shown.
  if (!isWebKit && (await isHeard())) return
  await self.registration.showNotification(title, {
    body, tag, renotify: Boolean(tag), lang, dir, icon: '/icon-192.png', badge: '/badge-96.png', data: { path: pathOf(path) },
  })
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
self.addEventListener('push', (event) => event.waitUntil(show(read(event))))
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(open(pathOf(event.notification.data?.path)))
})
