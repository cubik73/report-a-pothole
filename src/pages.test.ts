import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Answers, firstIncomplete, pages, readFields } from './pages.ts'

const errors = (slug: string, answers: Answers) => pages.find((page) => page.slug === slug)!.validate(answers)
const date = (day: string, month: string, year: string) =>
  errors('noticed', { 'noticed-day': day, 'noticed-month': month, 'noticed-year': year })
const place = (latitude: string, longitude: string) =>
  Object.keys(errors('location', { road: 'A660', town: 'Leeds', latitude, longitude }))

test('coordinates are optional, but need both values', () => {
  assert.deepEqual(place('', ''), [])
  assert.deepEqual(place('53.79648', '-1.54785'), [])
  assert.deepEqual(place('53.79648', ''), ['longitude'])
  assert.deepEqual(place('', '-1.54785'), ['latitude'])
})

test('coordinates must be numbers in the UK', () => {
  assert.deepEqual(place('-1.54785', '53.79648'), ['latitude', 'longitude'])
  assert.deepEqual(place('53°47′N', '1e0'), ['latitude', 'longitude'])
})

test('date names the missing parts and points at the first one', () => {
  assert.deepEqual(date('4', '', ''), { 'noticed-month': 'Date you first noticed the pothole must include a month and year' })
  assert.deepEqual(Object.keys(date('', '', '')), ['noticed-day'])
})

test('date must be real and not in the future', () => {
  assert.deepEqual(date('29', '2', '2024'), {})
  assert.match(date('29', '2', '2025')['noticed-day']!, /real date/)
  assert.match(date('x', '2', '2025')['noticed-day']!, /real date/)
  assert.match(date('1', '1', '2999')['noticed-day']!, /today or in the past/)
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format().split('-')
  assert.deepEqual(date(day!, month!, year!), {})
})

test('size must be one of the options', () => {
  assert.deepEqual(errors('size', { size: 'small' }), {})
  assert.ok(errors('size', { size: 'constructor' }).size)
})

test('email is optional, but must look like one', () => {
  assert.deepEqual(errors('email', { email: '' }), {})
  assert.deepEqual(errors('email', { email: 'name@example.com' }), {})
  assert.ok(errors('email', { email: 'nope' }).email)
})

test('an optional page still has to be submitted', () => {
  const answers: Answers = { road: 'A660', town: 'Leeds', latitude: '', longitude: '', size: 'small', 'noticed-day': '4', 'noticed-month': '12', 'noticed-year': '2025' }
  assert.equal(firstIncomplete(answers)?.slug, 'email')
  assert.equal(firstIncomplete({ ...answers, email: '' }), undefined)
})

test('readFields ignores unknown and non-string input', () => {
  const page = pages.find((p) => p.slug === 'email')!
  assert.deepEqual(readFields(page, { email: ' a@b.co ', admin: '1' }), { email: 'a@b.co' })
  assert.deepEqual(readFields(page, { email: ['a@b.co', 'c@d.co'] }), { email: '' })
  assert.deepEqual(readFields(page, undefined), { email: '' })
})
