import { randomBytes, randomInt } from 'node:crypto'
import path from 'node:path'
import express, { type NextFunction, type Request, type Response } from 'express'
import session from 'express-session'
import nunjucks from 'nunjucks'
import { type Answers, firstIncomplete, pages, readFields, sizes } from './pages.ts'

declare module 'express-session' {
  interface SessionData {
    answers: Answers
    reference: string
  }
}

const root = path.join(import.meta.dirname, '..')
const govuk = path.join(root, 'node_modules/govuk-frontend/dist')
const production = process.env.NODE_ENV === 'production'

const app = express()
app.disable('x-powered-by')
if (production) app.set('trust proxy', 1)
app.set('view engine', 'njk')
nunjucks.configure([path.join(root, 'src/views'), govuk], { autoescape: true, express: app })

app.use((_req, res, next) => {
  res.locals.cspNonce = randomBytes(16).toString('base64')
  res.set({
    'Content-Security-Policy': `default-src 'self'; script-src 'self' 'nonce-${res.locals.cspNonce}'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`,
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
  })
  next()
})

app.use('/public', express.static(path.join(root, 'public')))
app.use('/public', express.static(path.join(root, 'src/client')))
app.use('/public', express.static(path.join(govuk, 'govuk'), { index: false }))
app.use('/public', express.static(path.join(root, 'node_modules/exifreader/dist'), { index: false }))

app.use((_req, res, next) => {
  // Answers must not be readable from the browser cache after the session ends.
  res.set('Cache-Control', 'no-store')
  next()
})
app.use(express.urlencoded({ extended: false, limit: '10kb' }))
app.use(
  session({
    // shortcut: sessions live in memory and end on restart, use a shared store to run more than one process
    secret: process.env.SESSION_SECRET ?? randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    // SameSite=Lax keeps the session cookie off cross-site POSTs, which is the CSRF protection.
    cookie: { httpOnly: true, sameSite: 'lax', secure: production, maxAge: 60 * 60 * 1000 },
  }),
)

app.get('/', (_req, res) => res.render('start', { firstPage: pages[0]!.slug }))

pages.forEach((page, index) => {
  const backLink = (answers: Answers) => {
    if (!firstIncomplete(answers)) return '/check-answers'
    return index === 0 ? '/' : `/${pages[index - 1]!.slug}`
  }

  app.get(`/${page.slug}`, (req, res) => {
    const answers = req.session.answers ?? {}
    const incomplete = firstIncomplete(answers)
    if (incomplete && pages.indexOf(incomplete) < index) return res.redirect(`/${incomplete.slug}`)
    res.render(page.slug, { page, answers, sizes, errors: {}, backLink: backLink(answers) })
  })

  app.post(`/${page.slug}`, (req, res) => {
    const saved = req.session.answers ?? {}
    const submitted = readFields(page, req.body)
    const errors = page.validate(submitted)
    if (Object.keys(errors).length) {
      return res.status(400).render(page.slug, { page, answers: submitted, sizes, errors, backLink: backLink(saved) })
    }
    req.session.answers = { ...saved, ...submitted }
    // Once everything is answered this was a change, so go straight back to the check page.
    const next = firstIncomplete(req.session.answers) ? pages[index + 1]?.slug : undefined
    res.redirect(`/${next ?? 'check-answers'}`)
  })
})

app.get('/check-answers', (req, res) => {
  const answers = req.session.answers ?? {}
  const incomplete = firstIncomplete(answers)
  if (incomplete) return res.redirect(`/${incomplete.slug}`)
  const noticed = new Date(Date.UTC(Number(answers['noticed-year']), Number(answers['noticed-month']) - 1, Number(answers['noticed-day'])))
  res.render('check-answers', {
    answers,
    size: sizes[answers.size!],
    noticed: noticed.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    backLink: `/${pages.at(-1)!.slug}`,
  })
})

app.post('/check-answers', (req, res) => {
  // A repeated submit has no answers left, so show the confirmation it already has.
  if (!req.session.answers && req.session.reference) return res.redirect('/confirmation')
  const incomplete = firstIncomplete(req.session.answers ?? {})
  if (incomplete) return res.redirect(`/${incomplete.slug}`)
  // A real service would send the report to the council here. The demo discards it.
  req.session.reference = `PH-${randomInt(100_000, 1_000_000)}`
  delete req.session.answers
  res.redirect('/confirmation')
})

app.get('/confirmation', (req, res) => {
  if (!req.session.reference) return res.redirect('/')
  res.render('confirmation', { reference: req.session.reference })
})

app.use((_req, res) => {
  res.status(404).render('error', { title: 'Page not found', message: 'If you typed the web address, check it is correct.' })
})

app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(err)
  const status = err.status ?? 500
  if (status >= 500) console.error(err)
  res.status(status).render('error', { title: 'Sorry, there is a problem with the service', message: 'Try again later.' })
})

const port = process.env.PORT ?? 3000
app.listen(port, () => console.log(`Report a pothole: http://localhost:${port}`))
